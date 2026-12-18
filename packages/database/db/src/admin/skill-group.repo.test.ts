import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applySkillGroupChanges as apply, type HiddenSkill, type SkillGroup, SkillGroupConflictError, SkillGroupValidationError } from './skill-group.repo';

import { prisma } from '@/lib/prisma';

const skill = (skillId: string) => ({ skillId, skillName: '스킬', jobId: '01' });
const create = [{ name: '묶음', members: [skill('10'), skill('002')] }];
const ref = { key: 'g002', expectedRevision: 1 };

function fake() {
  const original = prisma.$transaction;
  const groups = new Map<string, SkillGroup>();
  const hidden = new Map<string, HiddenSkill>();
  const actions: string[] = [];
  let calls = 0;
  const history = {
    create({ data }: { data: { action: string } }) {
      actions.push(data.action);
    },
  };
  type GroupFields = Omit<SkillGroup, 'members'>;
  type MemberWrite = { create?: SkillGroup['members']; deleteMany?: { skillId: { in: string[] } } };
  const tx = {
    $queryRaw: () => {},
    skillGroup: {
      findMany: () => [...groups.values()],
      create: ({ data }: { data: GroupFields & { members: { create: SkillGroup['members'] } } }) => groups.set(data.key, { ...data, members: data.members.create }),
      update({ data }: { data: GroupFields & { members: MemberWrite } }) {
        const remove = data.members.deleteMany?.skillId.in ?? [];
        const remaining = groups.get(data.key)!.members.filter((m) => !remove.includes(m.skillId));
        groups.set(data.key, { ...data, members: [...remaining, ...(data.members.create ?? [])] });
      },
      delete: ({ where }: { where: { key: string } }) => groups.delete(where.key),
    },
    hiddenSkill: {
      findMany: () => [...hidden.values()],
      upsert: ({ create }: { create: HiddenSkill }) => hidden.set(create.skillId, create),
      delete: ({ where }: { where: { skillId: string } }) => hidden.delete(where.skillId),
    },
    skillGroupRevision: history,
    hiddenSkillRevision: history,
  };
  prisma.$transaction = (async (run: (client: typeof tx) => Promise<unknown>) => {
    calls++;
    return run(tx);
  }) as typeof original;
  return {
    actions,
    hidden,
    calls: () => calls,
    restore: () => {
      prisma.$transaction = original;
    },
  };
}

test('invalid inputs report their item before opening a transaction', async (t) => {
  const db = fake();
  t.after(db.restore);
  for (const input of [
    { create: [{ name: ' ', members: create[0].members }] },
    { create: [{ name: 'x', members: [] }] },
    { create: [{ name: 'x', members: [skill('1'), skill('1')] }] },
    { hideSkills: [skill('12x')] },
    { showSkills: [''] },
    { delete: [{ ...ref, key: 'bad' }] },
    { update: [{ ...ref, expectedRevision: 0 }] },
  ])
    await assert.rejects(apply(input), SkillGroupValidationError);
  assert.equal(db.calls(), 0);
});

test('rejects duplicate membership, grouped visibility, undersized groups and stale revisions', async (t) => {
  const db = fake();
  t.after(db.restore);
  const result = await apply({ create });
  assert.equal(result.groups[0].key, ref.key);
  await assert.rejects(apply({ create: [{ name: 'x', members: [skill('1'), skill('10')] }] }), /10 already belongs/);
  await assert.rejects(apply({ hideSkills: [skill('10')] }), SkillGroupValidationError);
  await assert.rejects(apply({ showSkills: ['10'] }), SkillGroupValidationError);
  await assert.rejects(apply({ update: [{ ...ref, removeMembers: ['10', '002'] }] }), SkillGroupValidationError);
  const edited = await apply({ update: [{ ...ref, name: 'new' }], hideGroups: [ref] });
  assert.equal(edited.groups[0].revision, 3);
  await assert.rejects(apply({ delete: [ref] }), SkillGroupConflictError);
  assert.deepEqual(db.actions, ['create', 'update', 'hide']);
});

test('individual visibility is idempotent and creation absorbs hidden skills', async (t) => {
  const db = fake();
  t.after(db.restore);
  const entry = { ...skill('002'), reason: '이벤트' };
  assert.deepEqual(await apply({ hideSkills: [entry, entry], showSkills: ['99'] }), { groups: [], changed: 1, unchanged: 2 });
  const { groups } = await apply({ create });
  assert.equal(groups[0].hidden, true);
  assert.equal(groups[0].hiddenReason, entry.reason);
  assert.equal(db.hidden.size, 0);
  assert.equal((await apply({ hideGroups: [{ ...ref, reason: entry.reason }] })).unchanged, 1);
  assert.deepEqual(db.actions, ['hide', 'show', 'create']);
});

test('adding a hidden skill transfers visibility and preserves the original key', async (t) => {
  const db = fake();
  t.after(db.restore);
  await apply({ create, hideSkills: [skill('1')] });
  const { groups } = await apply({ update: [{ ...ref, removeMembers: ['002'], addMembers: [skill('1')] }] });
  assert.equal(groups[0].key, ref.key);
  assert.equal(groups[0].hidden, true);
  assert.equal(db.hidden.size, 0);
  assert.deepEqual(db.actions, ['create', 'hide', 'show', 'members']);
  await apply({ showGroups: [{ ...ref, expectedRevision: 2 }] });
  await apply({ delete: [{ ...ref, expectedRevision: 3 }] });
  assert.deepEqual(db.actions.slice(-2), ['show', 'delete']);
});

test('a single-member group records a standalone skill', async (t) => {
  const db = fake();
  t.after(db.restore);
  const result = await apply({ create: [{ name: '단독', members: [skill('7')] }] });
  assert.equal(result.groups[0].key, 'g7');
  assert.equal(result.groups[0].members.length, 1);
});

test('creation can hide the new group and keep its note in one transaction', async (t) => {
  const db = fake();
  t.after(db.restore);
  const { groups } = await apply({ create: [{ ...create[0], hidden: true, hiddenReason: '탈것', note: '메모' }] });
  assert.equal(db.calls(), 1);
  assert.equal(groups[0].hidden, true);
  assert.equal(groups[0].hiddenReason, '탈것');
  assert.equal(groups[0].note, '메모');
  assert.ok(groups[0].updatedAt instanceof Date);
  await assert.rejects(apply({ create: [{ ...create[0], hidden: 'yes' as unknown as boolean }] }), SkillGroupValidationError);
});
