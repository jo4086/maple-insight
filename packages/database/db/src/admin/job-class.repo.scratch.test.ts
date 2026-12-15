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

test('renames history and confirms from the saved metadata in one batch', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const uuid = randomUUID();
  const numericId = BigInt(`0x${uuid.replaceAll('-', '')}`).toString();
  const draft: JobClassInput = {
    key: `app-${uuid}`,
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
  const created = await saveJobClass({ jobClass: draft, expectedRevision: 0 });
  const key = `scratch-class-${uuid}`;
  const batch = {
    keyChanges: [{ from: draft.key, to: key, expectedRevision: 1 }],
    confirmations: [{ key, confirmed: true, expectedRevision: 1 }],
    classes: [],
  };
  await assert.rejects(applyJobClassChanges(batch), { name: 'JobClassConfirmationError' });
  assert.equal((await listJobClassRevisions(draft.key)).length, 1);
  assert.deepEqual(await listJobClassRevisions(key), []);

  const affiliationKey = `scratch-${uuid.replaceAll('-', '').replace(/\d/g, (digit) => 'ghijklmnop'[Number(digit)])}`;
  const jobClass: JobClassInput = {
    ...draft,
    key,
    englishName: 'Scratch Class',
    classGroupKeys: ['warrior'],
    affiliationKey,
    mainStats: ['STR'],
    advancements: [{ jobId: numericId, stage: 4 }],
  };
  const [confirmed] = await applyJobClassChanges({
    ...batch,
    affiliations: [{ key: affiliationKey, label: `Scratch ${uuid}`, sortOrder: 0 }],
    classes: [{ jobClass, expectedRevision: 1 }],
  });
  assert.equal(confirmed.id, created.id);
  assert.equal(confirmed.revision, 4);
  assert.ok(confirmed.confirmedAt instanceof Date);
  assert.deepEqual(await listJobClassRevisions(draft.key), []);
  const history = await listJobClassRevisions(key);
  assert.deepEqual(
    history.map(({ classKey, action, revision, after }) => [classKey, action, revision, (after as { confirmed: boolean }).confirmed]),
    [[key, 'confirm', 4, true], [key, 'update', 3, false], [key, 'rename', 2, false], [key, 'create', 1, false]],
  );
  await assert.rejects(deactivateJobClass({ key, expectedRevision: 4 }), /Only existing unconfirmed app/);
  const [inactive] = await applyJobClassChanges({
    classes: [],
    confirmations: [{ key, confirmed: false, expectedRevision: 4 }],
    deactivations: [{ key, expectedRevision: 4 }],
  });
  assert.equal(inactive.revision, 6);
  assert.equal(inactive.active, false);
  assert.equal(inactive.confirmedAt, null);
});

test('enforces confirmation and key CHECK constraints in PostgreSQL', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const uuid = randomUUID();
  const insert = (key: string, source: string, confirmedAt: Date | null) =>
    prisma.$executeRaw`INSERT INTO game_rule.job_classes (key, source, display_name, confirmed_at, updated_at)
      VALUES (${key}, ${source}, 'Scratch CHECK', ${confirmedAt}, now())`;
  await assert.rejects(insert(`taxonomy-${uuid}`, 'taxonomy', null), /job_classes_taxonomy_confirmed_check/);
  await assert.rejects(insert(`app-${uuid}`, 'app', new Date()), /job_classes_confirmed_key_check/);
  await assert.rejects(insert(`Invalid-${uuid}`, 'app', null), /job_classes_key_check/);
  assert.equal(await insert(`app-${uuid}`, 'app', null), 1);
  assert.equal(await insert(`scratch-${uuid}`, 'app', new Date()), 1);
});
