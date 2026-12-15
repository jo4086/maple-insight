import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import {
  applyJobClassChanges,
  JobClassConflictError,
  JobClassConfirmationError,
  getJobClassConfirmationMissing,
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
  assert.equal(validateJobClassInput({ ...hero, source: 'app' }).key, 'hero');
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
    confirmedAt: null as Date | null,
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
        create: async ({ data }: { data: { confirmedAt: Date } }) => {
          assert.ok(data.confirmedAt instanceof Date);
          stored.confirmedAt = data.confirmedAt;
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
  stored.confirmedAt = null;
  assert.deepEqual((await seedJobClasses(seed)).classes.differing, ['hero']);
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

test('deactivates an app class after writing children and records both revisions in one transaction', async (t) => {
  const key = 'app-00000000-0000-4000-8000-000000000000';
  const current = { ...hero, source: 'app', key, id: 2n, active: true, revision: 3, advancements: [], weapons: [] };
  const operations: string[] = [];
  mockTransaction(t, async (run) =>
    run({
      jobClass: {
        findUnique: async ({ where }: { where: { key: string } }) => (where.key === key ? current : null),
        createManyAndReturn: async () => {
          operations.push('create');
          return [{ id: 1n }];
        },
        updateMany: async ({ where, data }: { where: object; data: object }) => {
          assert.deepEqual(where, { key, revision: 3 });
          assert.deepEqual(data, { active: false, revision: { increment: 1 } });
          operations.push('deactivate');
          return { count: 1 };
        },
        findUniqueOrThrow: async ({ where }: { where: { key: string } }) => where,
      },
      jobClassAdvancement: {
        findFirst: async () => null,
        createMany: async () => operations.push('advancements'),
      },
      jobClassRevision: {
        create: async ({ data }: { data: { action: string; revision: number; before?: { active: boolean }; after: { active: boolean } } }) => {
          operations.push(data.action);
          if (data.action === 'deactivate') {
            assert.equal(data.revision, 4);
            assert.equal(data.before?.active, true);
            assert.equal(data.after.active, false);
          }
        },
      },
    }),
  );
  const rows = await applyJobClassChanges({ classes: [{ jobClass: hero, expectedRevision: 0 }], deactivations: [{ key, expectedRevision: 3, reason: 'retired' }] });
  assert.deepEqual(rows, [{ key: 'hero' }, { key }]);
  assert.deepEqual(operations, ['create', 'advancements', 'create', 'deactivate', 'deactivate']);
});

test('a deactivation revision conflict rolls back an earlier catalog write', async (t) => {
  const key = 'app-00000000-0000-4000-8000-000000000000';
  const committed: string[] = [];
  const attempted: string[] = [];
  mockTransaction(t, async (run) => {
    const result = await run({
      jobRace: { createMany: async () => attempted.push('race') },
      jobClass: { findUnique: async () => ({ key, revision: 3 }) },
    });
    committed.push(...attempted);
    return result;
  });
  await assert.rejects(
    applyJobClassChanges({
      classes: [],
      races: [{ key: 'new-race', label: '새 종족', sortOrder: 0 }],
      deactivations: [{ key, expectedRevision: 2 }],
    }),
    JobClassConflictError,
  );
  assert.deepEqual(attempted, ['race']);
  assert.deepEqual(committed, []);
});

test('updates and deactivates the same class against its original revision', async (t) => {
  const key = 'app-00000000-0000-4000-8000-000000000000';
  const jobClass: JobClassInput = { ...hero, key, source: 'app', advancements: [] };
  let current = { ...jobClass, id: 1n, active: true, revision: 2 };
  const revisions: { action: string; revision: number }[] = [];
  mockTransaction(t, async (run) =>
    run({
      jobClass: {
        findUnique: async () => current,
        updateMany: async ({ where, data }: { where: { revision: number }; data: { englishName?: string; active?: boolean } }) => {
          assert.equal(where.revision, current.revision);
          current = { ...current, ...data, revision: current.revision + 1 };
          return { count: 1 };
        },
        findUniqueOrThrow: async () => current,
      },
      jobClassAdvancement: { deleteMany: async () => {} },
      jobClassWeapon: { deleteMany: async () => {} },
      jobClassRevision: { create: async ({ data }: { data: { action: string; revision: number } }) => revisions.push({ action: data.action, revision: data.revision }) },
    }),
  );
  const rows = await applyJobClassChanges({
    classes: [{ jobClass: { ...jobClass, englishName: 'Updated' }, expectedRevision: 2 }],
    deactivations: [{ key, expectedRevision: 2 }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].active, false);
  assert.equal(rows[0].englishName, 'Updated');
  assert.deepEqual(revisions, [
    { action: 'update', revision: 3 },
    { action: 'deactivate', revision: 4 },
  ]);
});

function mockConfirmationClass(t: TestContext, input: JobClassInput, confirmedAt: Date | null = null) {
  let row = {
    ...input,
    advancements: input.advancements.map(({ jobId, stage }) => ({ jobId, stage: new Prisma.Decimal(stage) })),
    id: 1n,
    active: true,
    confirmedAt,
    revision: 1,
  };
  const historyMoves: object[] = [];
  const revisions: {
    classKey: string;
    action: string;
    revision: number;
    before: { key: string; confirmed: boolean };
    after: { key: string; confirmed: boolean };
  }[] = [];
  mockTransaction(t, async (run) =>
    run({
      jobClass: {
        findUnique: async ({ where }: { where: { key: string } }) => (where.key === row.key ? row : null),
        findUniqueOrThrow: async () => row,
        updateMany: async ({ where, data }: { where: { key: string; revision: number }; data: Partial<Omit<typeof row, 'revision'>> }) => {
          assert.deepEqual(where, { key: row.key, revision: row.revision });
          row = { ...row, ...data, revision: row.revision + 1 };
          return { count: 1 };
        },
      },
      jobClassRevision: {
        create: async ({ data }: { data: (typeof revisions)[number] }) => revisions.push(data),
        updateMany: async (args: object) => historyMoves.push(args),
      },
    }),
  );
  return { revisions, historyMoves };
}

test('renames an app draft and records the old and new keys in the revision', async (t) => {
  const { revisions, historyMoves } = mockConfirmationClass(t, appClass);
  const key = 'new-class';
  await assert.rejects(applyJobClassChanges({ classes: [], keyChanges: [{ from: appClass.key, to: 'Bad Key', expectedRevision: 1 }] }), /Invalid new job class key/);
  await assert.rejects(applyJobClassChanges({ classes: [], keyChanges: [{ from: appClass.key, to: key, expectedRevision: 2 }] }), JobClassConflictError);
  const [row] = await applyJobClassChanges({ classes: [], keyChanges: [{ from: appClass.key, to: key, expectedRevision: 1 }] });
  assert.equal(row.key, key);
  assert.deepEqual(historyMoves, [{ where: { classKey: appClass.key }, data: { classKey: key } }]);
  const [revision] = revisions;
  assert.equal(revision.action, 'rename');
  assert.equal(revision.revision, 2);
  assert.equal(revision.classKey, key);
  assert.equal(revision.before.key, appClass.key);
  assert.equal(revision.after.key, key);
  assert.equal(revision.before.confirmed, false);
  assert.equal(revision.after.confirmed, false);
});

test('reports all missing confirmation fields and leaves the revision unchanged', async (t) => {
  const jobClass = { ...appClass, displayName: ' ', classGroupKeys: [], mainStats: [] };
  const { revisions } = mockConfirmationClass(t, jobClass);
  const missing = ['displayName', 'englishName', 'key', 'stage4JobId', 'classGroupKeys', 'affiliationKey', 'mainStats'];
  assert.deepEqual(getJobClassConfirmationMissing(jobClass), missing);
  await assert.rejects(
    applyJobClassChanges({ classes: [], confirmations: [{ key: jobClass.key, confirmed: true, expectedRevision: 1 }] }),
    (error: unknown) => {
      assert.ok(error instanceof JobClassConfirmationError);
      assert.equal(error.key, jobClass.key);
      assert.deepEqual(error.missing, missing);
      return true;
    },
  );
  assert.deepEqual(revisions, []);
});

test('blocks deactivation of confirmed app classes and applies unconfirmation first in a batch', async (t) => {
  const jobClass = { ...appClass, key: 'confirmed-class' };
  const { revisions } = mockConfirmationClass(t, jobClass, new Date());
  const deactivations = [{ key: jobClass.key, expectedRevision: 1 }];
  await assert.rejects(applyJobClassChanges({ classes: [], deactivations }), /Only existing unconfirmed app/);
  await assert.rejects(
    applyJobClassChanges({ classes: [], keyChanges: [{ from: jobClass.key, to: 'other-class', expectedRevision: 1 }] }),
    /Only unconfirmed app/,
  );
  const [row] = await applyJobClassChanges({
    classes: [],
    confirmations: [{ key: jobClass.key, confirmed: false, expectedRevision: 1 }],
    deactivations,
  });
  assert.equal(row.active, false);
  assert.equal(row.confirmedAt, null);
  assert.deepEqual(
    revisions.map(({ action, revision, before, after }) => [action, revision, before.confirmed, after.confirmed]),
    [['unconfirm', 2, true, false], ['deactivate', 3, false, false]],
  );
});

test('rejects unconfirmation of taxonomy classes', async (t) => {
  const { revisions } = mockConfirmationClass(t, hero, new Date());
  await assert.rejects(
    applyJobClassChanges({ classes: [], confirmations: [{ key: hero.key, confirmed: false, expectedRevision: 1 }] }),
    /Only app job classes can be unconfirmed/,
  );
  assert.deepEqual(revisions, []);
});

test('confirms an app class with complete metadata and records the transition', async (t) => {
  const jobClass: JobClassInput = {
    ...appClass,
    key: 'complete-class',
    englishName: 'Complete Class',
    affiliationKey: 'adventurer',
    advancements: [{ jobId: '112', stage: 4 }],
  };
  const { revisions } = mockConfirmationClass(t, jobClass);
  const [row] = await applyJobClassChanges({
    classes: [],
    confirmations: [{ key: jobClass.key, confirmed: true, expectedRevision: 1 }],
  });
  assert.ok(row.confirmedAt instanceof Date);
  assert.equal(row.revision, 2);
  assert.deepEqual(
    revisions.map(({ action, revision, before, after }) => [action, revision, before.confirmed, after.confirmed]),
    [['confirm', 2, false, true]],
  );
});

test('prevents changing a taxonomy class source to bypass confirmation restrictions', async (t) => {
  mockConfirmationClass(t, hero, new Date());
  await assert.rejects(saveJobClass({ jobClass: { ...hero, source: 'app' }, expectedRevision: 1 }), /source cannot be changed/);
});
