import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

import { applyJobClassChanges, deactivateJobClass, JobClassConflictError, listJobClassRevisions, listJobClasses, saveJobClass, type JobClassInput } from './job-class.repo';

import { prisma } from '@/lib/prisma';

let enabled = false;
let connected = false;

before(async () => {
  const url = process.env.DATABASE_URL;
  if (!url || !decodeURIComponent(new URL(url).pathname).endsWith('_scratch')) return;
  connected = true;
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`select current_database() as name`;
  enabled = name.endsWith('_scratch');
});

after(async () => {
  if (connected) await prisma.$disconnect();
});

test('saves, revises and deactivates an app class with complete history', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const jobClass: JobClassInput = {
    key: `app-${randomUUID()}`,
    source: 'app',
    displayName: '테스트 직업',
    englishName: null,
    classGroupKeys: [],
    affiliationKey: null,
    raceKey: null,
    mainStats: [],
    subStats: [],
    advancements: [],
    weapons: [],
  };
  assert.equal((await saveJobClass({ jobClass, expectedRevision: 0 })).revision, 1);
  assert.equal((await saveJobClass({ jobClass, expectedRevision: 1 })).revision, 1);
  const classGroupKeys = ['thief', 'pirate'];
  const updated = await saveJobClass({ jobClass: { ...jobClass, englishName: 'Scratch Class', classGroupKeys }, expectedRevision: 1 });
  assert.deepEqual(updated.classGroupKeys, classGroupKeys);
  assert.equal(updated.revision, 2);
  await assert.rejects(saveJobClass({ jobClass, expectedRevision: 1 }), JobClassConflictError);
  const companion = { ...jobClass, key: `app-${randomUUID()}`, displayName: 'Second scratch class' };
  await assert.rejects(
    applyJobClassChanges({
      classes: [{ jobClass: companion, expectedRevision: 0 }],
      deactivations: [{ key: jobClass.key, expectedRevision: 1 }],
    }),
    JobClassConflictError,
  );
  assert.equal(
    (await listJobClasses({ includeInactive: true })).some(({ key }) => key === companion.key),
    false,
  );
  const [created, inactive] = await applyJobClassChanges({
    classes: [{ jobClass: companion, expectedRevision: 0 }],
    deactivations: [{ key: jobClass.key, expectedRevision: 2, reason: 'scratch batch' }],
  });
  assert.equal(created.revision, 1);
  assert.equal((await deactivateJobClass({ key: jobClass.key, expectedRevision: 3 })).revision, 3);
  assert.equal(inactive.active, false);
  assert.equal(inactive.revision, 3);
  assert.equal(
    (await listJobClasses()).some(({ key }) => key === jobClass.key),
    false,
  );
  const history = await listJobClassRevisions(jobClass.key);
  assert.deepEqual(
    history.map(({ action, revision }) => [action, revision]),
    [
      ['deactivate', 3],
      ['update', 2],
      ['create', 1],
    ],
  );
  assert.equal(history[1].before && (history[1].before as { englishName: string | null }).englishName, null);
  assert.equal((history[1].after as { englishName: string }).englishName, 'Scratch Class');
  assert.deepEqual((history[1].before as { classGroupKeys: string[] }).classGroupKeys, []);
  assert.deepEqual((history[1].after as { classGroupKeys: string[] }).classGroupKeys, classGroupKeys);
});

test('allows shared taxonomy advancements and preserves exclusive app advancements', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const suffix = randomUUID();
  const numericId = BigInt(`0x${suffix.replaceAll('-', '')}`).toString();
  const sharedJobId = `0${numericId}`;
  const appJobId = `1${numericId}`;
  const taxonomy: JobClassInput = {
    key: `scratch-shared-${suffix}`,
    source: 'taxonomy',
    displayName: 'Shared scratch class',
    englishName: null,
    classGroupKeys: [],
    affiliationKey: null,
    raceKey: null,
    mainStats: [],
    subStats: [],
    advancements: [{ jobId: sharedJobId, stage: 0 }],
    weapons: [],
  };
  const secondTaxonomy = { ...taxonomy, key: `scratch-other-${suffix}` };
  const app = { ...taxonomy, source: 'app' as const, key: `app-${randomUUID()}` };
  const secondApp = { ...app, key: `app-${randomUUID()}`, advancements: [] };

  assert.equal((await saveJobClass({ jobClass: taxonomy, expectedRevision: 0 })).advancements[0].jobId, sharedJobId);
  assert.equal((await saveJobClass({ jobClass: secondTaxonomy, expectedRevision: 0 })).advancements[0].jobId, sharedJobId);
  await assert.rejects(saveJobClass({ jobClass: app, expectedRevision: 0 }), /already-classified/);
  const exclusiveApp = { ...app, advancements: [{ jobId: appJobId, stage: 0 as const }] };
  await saveJobClass({ jobClass: exclusiveApp, expectedRevision: 0 });
  await saveJobClass({ jobClass: secondApp, expectedRevision: 0 });
  await assert.rejects(saveJobClass({ jobClass: { ...secondApp, advancements: exclusiveApp.advancements }, expectedRevision: 1 }), /already-classified/);
  const stored = (await listJobClasses()).find(({ key }) => key === secondApp.key);
  assert.equal(stored?.revision, 1);
  assert.deepEqual(stored.advancements, []);
});
