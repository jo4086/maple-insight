import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import {
  applyJobClassChanges,
  JobClassConflictError,
  saveJobClass,
  seedJobClasses,
  validateJobClassInput,
  type JobClassInput,
  JobClassAlreadyClassifiedError,
} from './job-class.repo';
import type { JobClassWeaponTypeInput } from './seed-weapon-types.repo';

import { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';

const hero: JobClassInput = {
  key: 'hero',
  source: 'taxonomy',
  displayName: '히어로',
  englishName: null,
  classGroupKeys: ['warrior'],
  affiliationKey: null,
  raceKey: null,
  mainStats: ['STR'],
  subStats: ['DEX'],
  advancements: [{ jobId: '000', stage: 0 }],
  weapons: [],
};

const subWeapon: JobClassWeaponTypeInput = {
  part: '메달',
  normalizedPart: '메달',
  category: 'subWeapon',
  handType: null,
  classGroupKeys: [],
  availabilityMode: 'common',
  allowedJobIds: [],
  isDedicated: false,
  weaponConstant: null,
  attackSpeed: null,
};

function mockTransaction(t: TestContext, transaction: (run: (tx: object) => Promise<unknown>) => Promise<unknown>) {
  const original = prisma.$transaction;
  prisma.$transaction = ((run: (tx: unknown) => Promise<unknown>) => transaction((tx) => run({ $queryRaw: async () => [], ...tx }))) as typeof original;
  t.after(() => {
    prisma.$transaction = original;
  });
}

test('validates class metadata and keeps the original job ID', () => {
  assert.equal(validateJobClassInput(hero).advancements[0].jobId, '000');
  assert.throws(() => validateJobClassInput({ ...hero, key: 'Hero' }), /source or key/);
  assert.throws(() => validateJobClassInput({ ...hero, source: 'app' }), /source or key/);
  assert.throws(() => validateJobClassInput({ ...hero, mainStats: ['MP'] }), /stats/);
  assert.throws(() => validateJobClassInput({ ...hero, advancements: [{ jobId: 'invalid', stage: 0 }] }), /advancement/);
  assert.throws(() => validateJobClassInput({ ...hero, advancements: [...hero.advancements, { jobId: '001', stage: 0 }] }), /Duplicate stages/);
});

test('validates class group arrays and preserves their order', () => {
  assert.deepEqual(validateJobClassInput({ ...hero, classGroupKeys: [] }).classGroupKeys, []);
  const xenon = { ...hero, key: 'xenon', classGroupKeys: ['thief', 'pirate'] };
  assert.deepEqual(validateJobClassInput(xenon).classGroupKeys, ['thief', 'pirate']);
  assert.throws(() => validateJobClassInput({ ...hero, classGroupKeys: ['warrior', 'unknown'] }), /Invalid class group/);
  assert.throws(() => validateJobClassInput({ ...hero, classGroupKeys: ['warrior', 'warrior'] }), /Duplicate class groups/);
});

test('reports the revision conflict before replacing children', async (t) => {
  mockTransaction(t, async (run) =>
    run({
      jobClass: { findUnique: async () => ({ revision: 2 }) },
    }),
  );
  await assert.rejects(saveJobClass({ jobClass: hero, expectedRevision: 1 }), {
    name: 'JobClassConflictError',
    key: 'hero',
    expectedRevision: 1,
    actualRevision: 2,
  });
});

test('slot mismatch rolls back pending weapon and catalog writes', async (t) => {
  const attempted: string[] = [];
  const committed: string[] = [];
  mockTransaction(t, async (run) => {
    const writes: string[] = [];
    const record = (operation: string) => {
      attempted.push(operation);
      writes.push(operation);
    };
    const result = await run({
      weaponType: {
        create: async () => {
          record('weapon');
          return { id: 1n };
        },
        findMany: async () => [{ id: 1n, category: 'subWeapon' }],
      },
      jobAffiliation: { createMany: async () => record('affiliation') },
      jobRace: { createMany: async () => record('race') },
      jobClass: { findUnique: async () => null },
    });
    committed.push(...writes);
    return result;
  });
  await assert.rejects(
    applyJobClassChanges({
      weaponTypes: [{ key: 'new-medal', weaponType: subWeapon }],
      affiliations: [{ key: 'adventurer', label: '모험가', sortOrder: 0 }],
      races: [{ key: 'human', label: '인간', sortOrder: 0 }],
      classes: [{ jobClass: { ...hero, weapons: [{ pendingKey: 'new-medal', slot: 'primary', sortOrder: 0 }] }, expectedRevision: 0 }],
    }),
    /category does not match slot primary/,
  );
  assert.deepEqual(attempted, ['weapon', 'affiliation', 'race']);
  assert.deepEqual(committed, []);
});

test('rejects missing primary weapon fields with the existing validation', async (t) => {
  mockTransaction(t, async (run) => run({}));
  await assert.rejects(
    applyJobClassChanges({
      weaponTypes: [{ key: 'invalid', weaponType: { ...subWeapon, category: 'weapon' } }],
      classes: [],
    }),
    /invalid handType/,
  );
});

test('reports a concurrent revision change during the update', async (t) => {
  let reads = 0;
  mockTransaction(t, async (run) =>
    run({
      jobClass: {
        findUnique: async () => (++reads === 1 ? { ...hero, advancements: [], revision: 1, active: true } : { revision: 2 }),
        updateMany: async () => ({ count: 0 }),
      },
    }),
  );
  await assert.rejects(saveJobClass({ jobClass: hero, expectedRevision: 1 }), JobClassConflictError);
});

test('seed creates one revision and reports changes without overwriting the class', async (t) => {
  const { weapons, ...jobClass } = hero;
  const stored = {
    ...jobClass,
    id: 1n,
    active: true,
    revision: 1,
    weapons,
    advancements: jobClass.advancements.map(({ jobId, stage }) => ({ jobId, stage: new Prisma.Decimal(stage) })),
  };
  let inserted = false;
  let revisionWrites = 0;
  mockTransaction(t, async (run) =>
    run({
      jobClass: {
        findUnique: async () => (inserted ? stored : null),
        create: async () => {
          inserted = true;
          return stored;
        },
      },
      jobClassAdvancement: { findMany: async () => [], createMany: async () => ({ count: 1 }) },
      jobClassRevision: {
        create: async () => {
          revisionWrites++;
        },
      },
    }),
  );

  const seed = { affiliations: [], races: [], classes: [jobClass], weapons: [] };
  assert.deepEqual((await seedJobClasses(seed)).classes, { inserted: ['hero'], unchanged: [], differing: [] });
  assert.deepEqual((await seedJobClasses(seed)).classes, { inserted: [], unchanged: ['hero'], differing: [] });
  assert.deepEqual((await seedJobClasses({ ...seed, classes: [{ ...jobClass, displayName: '다른 이름' }] })).classes, {
    inserted: [],
    unchanged: [],
    differing: ['hero'],
  });
  assert.equal(revisionWrites, 1);
  assert.equal(stored.displayName, '히어로');
});

const appClass: JobClassInput = {
  ...hero,
  key: 'app-00000000-0000-4000-8000-000000000001',
  source: 'app',
};

function mockAdvancementWrites(t: TestContext, existing: JobClassInput, updating?: JobClassInput) {
  const linked = [{ classId: 1n, jobId: '000', jobClass: { key: existing.key, source: existing.source } }];
  let locked = false;
  mockTransaction(t, async (run) =>
    run({
      $queryRaw: async () => {
        locked = true;
      },
      jobClass: {
        findUnique: async () => {
          assert.ok(locked);
          return updating ? { ...updating, id: 2n, active: true, revision: 1 } : null;
        },
        findUniqueOrThrow: async () => ({}),
        createManyAndReturn: async () => [{ id: 2n }],
        updateMany: async () => ({ count: 1 }),
      },
      jobClassAdvancement: {
        findFirst: async ({ where }: { where: { classId: { not: bigint }; jobId: { in: string[] }; jobClass?: { source: string } } }) =>
          linked.find((row) => row.classId !== where.classId.not && where.jobId.in.includes(row.jobId) && (!where.jobClass || where.jobClass.source === row.jobClass.source)) ??
          null,
        deleteMany: async () => ({ count: 0 }),
        createMany: async ({ data }: { data: { classId: bigint; jobId: string }[] }) => {
          linked.push(...data.map((row) => ({ ...row, jobClass: { key: 'linked', source: 'taxonomy' as const } })));
        },
      },
      jobClassWeapon: { deleteMany: async () => ({ count: 0 }) },
      jobClassRevision: { create: async () => ({}) },
    }),
  );
  return linked;
}

test('taxonomy classes can share an advancement', async (t) => {
  const linked = mockAdvancementWrites(t, hero);
  await saveJobClass({ jobClass: { ...hero, key: 'paladin' }, expectedRevision: 0 });
  assert.deepEqual(
    linked.map(({ jobId }) => jobId),
    ['000', '000'],
  );
});

test('app class creation rejects a job ID used by taxonomy', async (t) => {
  const linked = mockAdvancementWrites(t, hero);
  await assert.rejects(saveJobClass({ jobClass: appClass, expectedRevision: 0 }), {
    name: 'JobClassAlreadyClassifiedError',
    jobId: '000',
    classKey: appClass.key,
    existingClassKey: hero.key,
  });
  assert.equal(linked.length, 1);
});

test('app class update cannot attach a job ID used by another app class', async (t) => {
  const existing = { ...appClass, key: 'app-00000000-0000-4000-8000-000000000002' };
  const linked = mockAdvancementWrites(t, existing, { ...appClass, advancements: [] });
  await assert.rejects(saveJobClass({ jobClass: appClass, expectedRevision: 1 }), JobClassAlreadyClassifiedError);
  assert.equal(linked.length, 1);
});

test('taxonomy class cannot take a job ID already used by an app class', async (t) => {
  mockAdvancementWrites(t, appClass);
  await assert.rejects(saveJobClass({ jobClass: hero, expectedRevision: 0 }), /already-classified/);
});
