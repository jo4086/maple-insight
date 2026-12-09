/**
 * 0차 스킬 주입 규칙에서 쓸 수 있는 lineage 키와 조건 키.
 *
 * 규칙 데이터는 DB(`game_rule.skill_injection_rules`)로 옮겨 가지만, lineage → 직업명 매핑과
 * 조건 판정 로직은 코드가 소유한다. DB repository는 저장 전에 이 목록으로 값을 검증한다.
 */
export const zeroSkillLineageKeys = ['adventurer', 'cygnus', 'heroes', 'resistance', 'demon', 'nova', 'transcendent', 'friendsWorld', 'lef', 'anima'] as const;

export type ZeroSkillLineageKey = (typeof zeroSkillLineageKeys)[number];

export const zeroSkillConditionKeys = [
  'genesisWeaponLiberated',
  'destinyWeaponFirstLiberated',
  'destinyWeaponSecondLiberated',
  'astraRuinForceShieldLiberated',
  'advancedWeaponRefinement',
  'guildSkill',
] as const;

export type ZeroSkillConditionKey = (typeof zeroSkillConditionKeys)[number];

export const zeroSkillRuleVocabulary = {
  lineages: zeroSkillLineageKeys,
  conditions: zeroSkillConditionKeys,
} as const;
