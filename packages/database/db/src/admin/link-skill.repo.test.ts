import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LinkSkillValidationError, seedLinkSkills, validateLinkSkills } from './link-skill.repo';

import { prisma } from '@/lib/prisma';

const member = (skillId: string, role: 'owner' | 'receiver', variant: string | null = null) => ({ skillId, skillName: '데들리 인스팅트', jobId: role === 'owner' ? '2003' : '800000', role, variant });
const link = { name: '데들리 인스팅트', jobGroup: '영웅', job: '팬텀', members: [member('20030204', 'owner'), member('80000002', 'receiver')] };

function fake() {
  const original = prisma.$transaction;
  type Row = { name: string; jobGroup: string; job: string; sortOrder: number; note: string | null; updatedAt: Date; members: ReturnType<typeof member>[] };
  const rows = new Map<string, Row>();
  const tx = {
    linkSkill: {
      findMany: () => [...rows.values()],
      create: ({ data }: { data: Omit<Row, 'members' | 'updatedAt'> & { members: { create: Row['members'] } } }) => rows.set(data.name, { ...data, updatedAt: new Date(0), members: data.members.create }),
    },
    linkSkillMember: {
      findMany: () => [...rows.values()].flatMap((r) => r.members.map((m) => ({ skillId: m.skillId, link: { name: r.name } }))),
    },
  };
  prisma.$transaction = (async (run: (client: typeof tx) => Promise<unknown>) => run(tx)) as typeof original;
  return { rows, restore: () => (prisma.$transaction = original) };
}

test('validation needs owner and receiver and unique names and skillIDs', () => {
  assert.equal(validateLinkSkills([link])[0].members[1].role, 'receiver');
  for (const input of [
    [{ ...link, members: [member('1', 'owner')] }],
    [{ ...link, members: [member('1', 'owner'), member('1', 'receiver')] }],
    [link, link],
    [{ ...link, members: [member('1', 'owner'), { ...member('2', 'receiver'), role: 'other' }] }],
    [{ ...link, members: [member('1x', 'owner'), member('2', 'receiver')] }],
  ])
    assert.throws(() => validateLinkSkills(input), LinkSkillValidationError);
});

test('seed inserts once, then reports unchanged or differing without overwriting', async (t) => {
  const db = fake();
  t.after(db.restore);
  assert.deepEqual(await seedLinkSkills([link]), { inserted: ['데들리 인스팅트'], unchanged: [], differing: [] });
  assert.deepEqual(await seedLinkSkills([link]), { inserted: [], unchanged: ['데들리 인스팅트'], differing: [] });
  const changed = { ...link, job: '다른 직업' };
  assert.deepEqual(await seedLinkSkills([changed]), { inserted: [], unchanged: [], differing: ['데들리 인스팅트'] });
  assert.equal(db.rows.get('데들리 인스팅트')!.job, '팬텀');
  await assert.rejects(seedLinkSkills([{ ...link, name: '다른 링크' }]), /already belongs/);
});
