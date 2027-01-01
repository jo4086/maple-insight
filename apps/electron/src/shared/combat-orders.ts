/** 팔라딘 계열 jobID. 3차 「컴뱃 오더스」(1211011)가 쓸만한 컴뱃 오더스 대신 +2레벨을 준다. */
const PALADIN_JOBS = new Set(['120', '121', '122'])

/**
 * 쓸만한 컴뱃 오더스 레벨 보정(사용자 규칙 2027-01-01). 늘 켜 둔다고 보고 계산한다.
 * - 대상: ms_skillLevel에 maxLevel + 2까지 레벨이 있는 스킬(주로 4차). 그 밖의 스킬은 0
 * - 팔라딘 계열은 전용 컴뱃 오더스로 +2, 나머지 직업은 +1
 */
export function combatOrdersBonus(skillId: string, maxLevel: number, topLevel: number): number {
  if (topLevel < maxLevel + 2) return 0
  return PALADIN_JOBS.has(skillId.slice(0, -4)) ? 2 : 1
}
