import type { JobGroup } from '../../../../shared/job-data'

export function stages(group: JobGroup): string[] {
  const numericStages = [
    ...new Set([...group.advancements.map(({ stage }) => String(stage)), '5', '6'])
  ].sort((a, b) => Number(a) - Number(b))
  const fifthIndex = numericStages.indexOf('5')
  numericStages.splice(fifthIndex, 0, 'hyper')
  return numericStages
}

/**
 * 하이퍼 스킬 대신 초월자 스킬을 쓰는 직업(사용자 확인 2026-12-23). 원본에 hyper 표시가 없어 이름으로 고른다.
 * 제로: jobID 10000(0차)에 있다.
 */
export const TRANSCENDENT_SKILLS: Record<string, readonly string[]> = {
  zero: [
    '래피드 타임',
    '타임 디스토션',
    '타임 홀딩',
    '타임 리와인드',
    '쉐도우 레인',
    '인탠시브 타임'
  ]
}

/** 직업의 초월자 스킬 이름(없으면 null: 하이퍼 스킬을 쓴다) */
export const transcendentOf = (group: JobGroup | null | undefined) =>
  (group?.classKey && TRANSCENDENT_SKILLS[group.classKey]) || null

export function stageLabel(stage: string, group?: JobGroup | null): string {
  if (stage === 'hyper') return transcendentOf(group) ? '초월자' : '하이퍼'
  return stage === '0' ? '0차' : `${stage}차`
}
