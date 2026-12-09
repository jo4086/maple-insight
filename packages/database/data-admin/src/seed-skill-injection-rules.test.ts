import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rawConditionalZeroSkillInjectionRules, rawZeroSkillInjectionRules, zeroSkillRuleVocabulary } from '@maple/data-skill';
import { validateSkillInjectionRuleInput } from '@maple/db/admin';

import { buildSkillInjectionRuleSeedInput } from './seed-skill-injection-rules-input';

test('converts every zero skill constant into a valid DB rule', () => {
  const rules = buildSkillInjectionRuleSeedInput().map((rule) => validateSkillInjectionRuleInput(rule, zeroSkillRuleVocabulary));

  assert.equal(rules.length, 26);
  assert.equal(new Set(rules.map((rule) => rule.key)).size, 26);
  assert.deepEqual(
    rules.reduce<Record<string, number>>((counts, rule) => ({ ...counts, [rule.kind]: (counts[rule.kind] ?? 0) + 1 }), {}),
    { commonZero: 1, classZero: 16, lineageZero: 3, conditionalZero: 6 },
  );
  const items = rules.flatMap((rule) => rule.skills);
  assert.equal(items.length, 56);
  assert.equal(items.filter((item) => item.matchBy === 'skillId').length, 50);
  assert.equal(items.filter((item) => item.matchBy === 'skillName').length, 6);
});

test('keeps the same skill IDs and targets as the constants', () => {
  const rules = new Map(buildSkillInjectionRuleSeedInput().map((rule) => [rule.key, rule]));
  for (const source of [...rawZeroSkillInjectionRules, ...rawConditionalZeroSkillInjectionRules]) {
    const rule = rules.get(source.key);
    assert.ok(rule, source.key);
    assert.deepEqual(
      rule.skills.map((skill) => [skill.skillId, skill.jobId, skill.skillName]),
      source.skills.map((skill) => [skill.skillID, skill.jobID, skill.skillName]),
    );
    const appliesTo: { classes?: readonly string[]; lineages?: readonly string[]; condition?: string } = source.appliesTo;
    assert.deepEqual(rule.classes, [...(appliesTo.classes ?? [])]);
    assert.deepEqual(rule.lineages, [...(appliesTo.lineages ?? [])]);
    assert.equal(rule.condition, appliesTo.condition ?? null);
  }
});
