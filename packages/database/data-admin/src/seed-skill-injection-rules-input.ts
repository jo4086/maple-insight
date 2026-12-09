import { rawCommonZeroSkillNames, rawConditionalZeroSkillInjectionRules, rawZeroSkillInjectionRules } from '@maple/data-skill';

/**
 * REQ002 seed 원천: `@maple/data-skill`의 0차 주입 규칙 상수 세 개를 DB 규칙 입력으로 바꾼다.
 * 확인되지 않은 규칙은 추가하지 않는다. 순서는 상수 정의 순서를 그대로 sortOrder로 쓴다.
 */

export const COMMON_ZERO_SKILL_NAMES_RULE_KEY = 'common-zero-names';

type SourceRule = {
  key: string;
  kind: string;
  appliesTo: { classes?: readonly string[]; lineages?: readonly string[]; condition?: string };
  skills: readonly { jobID: string; skillID: string; skillName: string; note?: string }[];
};

function fromSourceRule(rule: SourceRule, sortOrder: number) {
  return {
    key: rule.key,
    kind: rule.kind,
    classes: [...(rule.appliesTo.classes ?? [])],
    lineages: [...(rule.appliesTo.lineages ?? [])],
    condition: rule.appliesTo.condition ?? null,
    note: null,
    sortOrder,
    skills: rule.skills.map((skill) => ({
      matchBy: 'skillId',
      skillId: skill.skillID,
      skillName: skill.skillName,
      jobId: skill.jobID,
      note: skill.note ?? null,
    })),
  };
}

export function buildSkillInjectionRuleSeedInput() {
  const commonRule = {
    key: COMMON_ZERO_SKILL_NAMES_RULE_KEY,
    kind: 'commonZero',
    classes: [],
    lineages: [],
    condition: null,
    note: '전직업 공통으로 살리는 0차 스킬. 0차 jobID마다 skillID가 달라 이름으로 매칭한다.',
    sortOrder: 0,
    skills: rawCommonZeroSkillNames.map((skillName) => ({ matchBy: 'skillName', skillId: null, skillName, jobId: null, note: null })),
  };
  const sourceRules: readonly SourceRule[] = [...rawZeroSkillInjectionRules, ...rawConditionalZeroSkillInjectionRules];
  return [commonRule, ...sourceRules.map((rule, index) => fromSourceRule(rule, index + 1))];
}
