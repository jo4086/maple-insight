import assert from 'node:assert/strict';
import { test } from 'node:test';

import { classifySkillInjectionRuleItem, saveSkillInjectionRule, seedSkillInjectionRules, validateSkillInjectionRuleInput } from './skill-injection-rule.repo';

import { prisma } from '@/lib/prisma';

const vocabulary = { lineages: ['anima', 'lef'], conditions: ['guildSkill'] };

const valid = {
  key: 'anima-spirit-affinity',
  kind: 'lineageZero',
  classes: [],
  lineages: ['anima'],
  condition: null,
  note: null,
  sortOrder: 1,
  skills: [{ matchBy: 'skillId', skillId: '160020000', skillName: '정령친화', jobId: '16002', note: '렌 0차' }],
};

function rejects(patch: Record<string, unknown>, pattern: RegExp): void {
  assert.throws(() => validateSkillInjectionRuleInput({ ...valid, ...patch }, vocabulary), pattern);
}

test('accepts and normalizes a valid rule', () => {
  const rule = validateSkillInjectionRuleInput({ ...valid, note: '  ' }, vocabulary);
  assert.equal(rule.note, null);
  assert.equal(rule.skills[0].skillId, '160020000');
});

test('rejects malformed rules before touching the database', () => {
  rejects({ key: 'Anima Rule' }, /kebab-case/);
  rejects({ kind: 'sixth' }, /unknown kind/);
  rejects({ lineages: ['moon'] }, /unknown lineage moon/);
  rejects({ lineages: [] }, /do not match kind lineageZero/);
  rejects({ kind: 'commonZero' }, /do not match kind commonZero/);
  rejects({ kind: 'conditionalZero', lineages: [] }, /do not match kind conditionalZero/);
  rejects({ kind: 'conditionalZero', lineages: [], condition: 'unknownCondition' }, /unknown condition/);
  rejects({ skills: [] }, /non-empty list/);
  rejects({ skills: [valid.skills[0], valid.skills[0]] }, /duplicates/);
  rejects({ skills: [{ ...valid.skills[0], skillId: 'abc' }] }, /invalid skillId/);
  rejects({ skills: [{ ...valid.skills[0], matchBy: 'skillName' }] }, /must not have skillId or jobId/);
  rejects({ extra: true }, /malformed rule fields/);
  rejects({ sortOrder: -1 }, /sortOrder/);
});

test('allows class targets on lineage rules like the cygnus-elemental constant', () => {
  const rule = validateSkillInjectionRuleInput({ ...valid, lineages: [], classes: ['소울마스터', '플레임위자드'] }, vocabulary);
  assert.equal(rule.kind, 'lineageZero');
});

test('invalid input never opens a transaction', async () => {
  const original = prisma.$transaction;
  let transactions = 0;
  prisma.$transaction = (async () => {
    transactions++;
  }) as typeof original;
  try {
    await assert.rejects(saveSkillInjectionRule({ rule: { ...valid, kind: 'nope' }, expectedRevision: 0, vocabulary }), /unknown kind/);
    await assert.rejects(seedSkillInjectionRules([valid, valid], vocabulary), /duplicate keys/);
    await assert.rejects(seedSkillInjectionRules('nope', vocabulary), /must be a list/);
  } finally {
    prisma.$transaction = original;
  }
  assert.equal(transactions, 0);
});

test('classifies rule items against a version', () => {
  const byId = new Map([
    ['160020000', { skillId: '160020000', skillName: '정령친화', jobId: '16002' }],
    ['160020001', { skillId: '160020001', skillName: '새 이름', jobId: '16002' }],
    ['160020002', { skillId: '160020002', skillName: '복귀', jobId: '16000' }],
  ]);
  const byName = new Map([['정령의 축복', [{ skillId: '160020012', skillName: '정령의 축복', jobId: '16002' }]]]);
  const item = { matchBy: 'skillId' as const, skillName: '정령친화', jobId: '16002', note: null };

  assert.equal(classifySkillInjectionRuleItem({ ...item, skillId: '160020000' }, byId, byName).status, 'ok');
  assert.equal(classifySkillInjectionRuleItem({ ...item, skillId: '160020001' }, byId, byName).status, 'renamed');
  assert.equal(classifySkillInjectionRuleItem({ ...item, skillId: '160020002' }, byId, byName).status, 'jobMismatch');
  assert.equal(classifySkillInjectionRuleItem({ ...item, skillId: '999' }, byId, byName).status, 'missing');
  const byNameItem = { matchBy: 'skillName' as const, skillId: null, jobId: null, note: null };
  assert.equal(classifySkillInjectionRuleItem({ ...byNameItem, skillName: '정령의 축복' }, byId, byName).found.length, 1);
  assert.equal(classifySkillInjectionRuleItem({ ...byNameItem, skillName: '없는 스킬' }, byId, byName).status, 'missing');
});
