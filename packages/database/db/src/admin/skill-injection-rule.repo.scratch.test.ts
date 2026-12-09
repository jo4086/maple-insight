/**
 * REQ002 실제 DB 통합 테스트. 이름이 `_scratch`로 끝나는 임시 DB에서만 실행한다.
 *
 * DATABASE_URL=<..._scratch> pnpm exec tsx --test src/admin/skill-injection-rule.repo.scratch.test.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

import {
  listSkillInjectionRuleRevisions,
  listSkillInjectionRules,
  saveSkillInjectionRule,
  seedSkillInjectionRules,
  setSkillInjectionRuleActive,
  SkillInjectionRuleConflictError,
} from './skill-injection-rule.repo';

import { prisma } from '@/lib/prisma';

const vocabulary = { lineages: ['anima'], conditions: ['guildSkill'] };
const suffix = randomUUID().slice(0, 8);
let enabled = false;

function rule(key: string, skillIds: string[]) {
  return {
    key,
    kind: 'classZero',
    classes: ['렌'],
    lineages: [],
    condition: null,
    note: null,
    sortOrder: 1,
    skills: skillIds.map((skillId) => ({ matchBy: 'skillId', skillId, skillName: `스킬 ${skillId}`, jobId: '16002', note: null })),
  };
}

before(async () => {
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`select current_database() as name`;
  enabled = name.endsWith('_scratch');
});

after(async () => {
  await prisma.$disconnect();
});

test('saves, bumps revision, records history and rejects stale revisions', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const key = `scratch-save-${suffix}`;

  const created = await saveSkillInjectionRule({ rule: rule(key, ['160020001']), expectedRevision: 0, vocabulary });
  assert.equal(created.revision, 1);

  const unchanged = await saveSkillInjectionRule({ rule: rule(key, ['160020001']), expectedRevision: 1, vocabulary });
  assert.equal(unchanged.revision, 1, 'identical save must not create a revision');

  const updated = await saveSkillInjectionRule({ rule: rule(key, ['160020001', '160020002']), expectedRevision: 1, reason: '항목 추가', vocabulary });
  assert.equal(updated.revision, 2);
  assert.deepEqual(
    updated.skills.map((skill) => skill.skillId),
    ['160020001', '160020002'],
  );

  await assert.rejects(saveSkillInjectionRule({ rule: rule(key, ['160020003']), expectedRevision: 1, vocabulary }), SkillInjectionRuleConflictError);
  const [stored] = (await listSkillInjectionRules({ includeInactive: true })).filter((item) => item.key === key);
  assert.equal(stored.revision, 2, 'rejected save must not change the rule');
  assert.equal(stored.skills.length, 2);

  const deactivated = await setSkillInjectionRuleActive({ key, expectedRevision: 2, active: false, reason: '테스트' });
  assert.equal(deactivated.active, false);
  assert.equal(deactivated.revision, 3);
  assert.equal(
    (await listSkillInjectionRules()).some((item) => item.key === key),
    false,
  );

  const history = await listSkillInjectionRuleRevisions(key);
  assert.deepEqual(
    history.map(({ revision, action }) => [revision, action]),
    [
      [3, 'deactivate'],
      [2, 'update'],
      [1, 'create'],
    ],
  );
  assert.equal(history[1].reason, '항목 추가');
  assert.equal(history[1].before?.skills.length, 1);
  assert.equal(history[1].after.skills.length, 2);
});

test('seed is idempotent and reports differing rules without overwriting', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const key = `scratch-seed-${suffix}`;

  assert.deepEqual(await seedSkillInjectionRules([rule(key, ['160020001'])], vocabulary), { inserted: [key], unchanged: [], differing: [] });
  assert.deepEqual(await seedSkillInjectionRules([rule(key, ['160020001'])], vocabulary), { inserted: [], unchanged: [key], differing: [] });
  assert.deepEqual(await seedSkillInjectionRules([rule(key, ['160020009'])], vocabulary), { inserted: [], unchanged: [], differing: [key] });

  const [stored] = (await listSkillInjectionRules()).filter((item) => item.key === key);
  assert.equal(stored.skills[0].skillId, '160020001');
  assert.deepEqual(
    (await listSkillInjectionRuleRevisions(key)).map(({ action }) => action),
    ['seed'],
  );
});

test('database constraints reject rows that bypass the repository', async (t) => {
  if (!enabled) return t.skip('not a _scratch database');
  const insertRule = (key: string, kind: string, classes: string, lineages: string, condition: string | null) =>
    prisma.$executeRawUnsafe(
      `insert into game_rule.skill_injection_rules (key, kind, classes, lineages, condition, sort_order, updated_at) values ($1, $2, $3::text[], $4::text[], $5, 0, now())`,
      key,
      kind,
      classes,
      lineages,
      condition,
    );

  await assert.rejects(insertRule(`scratch-c1-${suffix}`, 'classZero', '{}', '{}', null), /skill_injection_rules_kind_check/);
  await assert.rejects(insertRule(`scratch-c2-${suffix}`, 'commonZero', '{렌}', '{}', null), /skill_injection_rules_kind_check/);
  await assert.rejects(insertRule(`scratch-c3-${suffix}`, 'conditionalZero', '{}', '{}', null), /skill_injection_rules_kind_check/);
  await assert.rejects(insertRule(`scratch-c4-${suffix}`, 'unknown', '{렌}', '{}', null), /skill_injection_rules_kind_check/);
  await assert.rejects(insertRule(`Scratch_Bad_${suffix}`, 'classZero', '{렌}', '{}', null), /skill_injection_rules_key_check/);

  const key = `scratch-raw-${suffix}`;
  await insertRule(key, 'lineageZero', '{소울마스터}', '{}', null);
  const [{ id }] = await prisma.$queryRawUnsafe<{ id: bigint }[]>(`select id from game_rule.skill_injection_rules where key = $1`, key);
  const insertSkill = (matchBy: string, skillId: string | null, skillName: string, jobId: string | null) =>
    prisma.$executeRawUnsafe(
      `insert into game_rule.skill_injection_rule_skills (rule_id, match_by, skill_id, skill_name, job_id, sort_order) values ($1, $2, $3, $4, $5, 0)`,
      id,
      matchBy,
      skillId,
      skillName,
      jobId,
    );

  await insertSkill('skillId', '10000246', '엘리멘탈 하모니', '1000');
  await assert.rejects(insertSkill('skillId', '10000246', '엘리멘탈 하모니', '1000'), /23505.*\(rule_id, skill_id\)/);
  await assert.rejects(insertSkill('skillId', null, '이름만', null), /skill_injection_rule_skills_match_check/);
  await assert.rejects(insertSkill('skillName', '1', '정령의 축복', null), /skill_injection_rule_skills_match_check/);
  await insertSkill('skillName', null, '정령의 축복', null);
  await assert.rejects(insertSkill('skillName', null, '정령의 축복', null), /23505.*\(rule_id, skill_name\)/);
  await assert.rejects(
    prisma.$executeRawUnsafe(`insert into game_rule.skill_injection_rule_revisions (rule_key, revision, action, after) values ($1, 1, 'update', '{}'::jsonb)`, key),
    /skill_injection_rule_revisions_before_check/,
  );
});
