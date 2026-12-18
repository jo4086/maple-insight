import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { after, test } from 'node:test';

import { applySkillGroupChanges as apply, listHiddenSkills, listSkillGroups, SkillGroupConflictError } from './skill-group.repo';

import { prisma } from '@/lib/prisma';

after(async () => {
  await prisma.$disconnect();
});

test('REQ004 apply, rollback, list and history', async (t) => {
  const url = process.env.DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_scratch')) return t.skip('requires _scratch database');
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!name.endsWith('_scratch')) return t.skip('requires _scratch database');

  const prefix = String(randomInt(100000000, 999999999));
  const members = ['0', '1'].map((n) => ({ skillId: prefix + n, skillName: '테스트', jobId: '0' }));
  const { skillId } = members[0];
  const key = 'g' + skillId;
  const ref = { key, expectedRevision: 1 };
  try {
    await apply({ hideSkills: [members[0]] });
    assert.ok((await listHiddenSkills()).some((s) => s.skillId === skillId));
    await apply({ create: [{ name: '테스트', members }] });
    assert.ok(!(await listHiddenSkills()).some((s) => s.skillId === skillId));
    await assert.rejects(apply({ update: [{ ...ref, name: 'rollback' }], showGroups: [{ key, expectedRevision: 2 }] }), SkillGroupConflictError);
    const group = (await listSkillGroups()).find((g) => g.key === key);
    assert.equal(group?.revision, 1);
    assert.equal(group.hidden, true);
    assert.deepEqual(group.members, members);
    await apply({ showGroups: [ref] });
    await apply({ delete: [{ key, expectedRevision: 2 }] });
    assert.equal(await prisma.skillGroupMember.count({ where: { skillId } }), 0);
    const history = await prisma.skillGroupRevision.findMany({ where: { groupKey: key }, orderBy: { id: 'asc' } });
    assert.deepEqual(
      history.map((r) => r.action),
      ['create', 'show', 'delete'],
    );
    assert.equal(await prisma.hiddenSkillRevision.count({ where: { skillId } }), 2);
  } finally {
    await prisma.skillGroup.deleteMany({ where: { key } });
    await prisma.hiddenSkill.deleteMany({ where: { skillId } });
    await prisma.skillGroupRevision.deleteMany({ where: { groupKey: key } });
    await prisma.hiddenSkillRevision.deleteMany({ where: { skillId } });
  }
});
