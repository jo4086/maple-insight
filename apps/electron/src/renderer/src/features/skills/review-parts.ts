import type { SixthPart } from '../../../../shared/skill-bonds'

/** 코어 점검 > 확인 필요 한 행: 추론 부속 중 사람이 봐야 하는 것(설명 없이 아이콘만 다름 등, 추론 note) */
export type ReviewPart = {
  job: string
  jobName: string
  parentId: string
  parentName: string
  skillId: string
  skillName: string
  note: string
  /** 지금 스킬 목록에 부속으로 보이는지 */
  show: boolean
}

/** skillID 앞자리가 jobID다(21141015 → 2114, 164141032 → 16414). 아이콘을 읽을 때 쓴다. */
export const jobIdOf = (skillId: string) => String(Math.floor(Number(skillId) / 10000))

/** 생성 JSON 부속에서 note가 붙은 구성(추론이 확신하지 못한 것)을 직업 · 부모 순으로 모은다. */
export function reviewParts(parts: readonly SixthPart[]): ReviewPart[] {
  return parts
    .flatMap((p) =>
      p.members
        .filter((m) => m.note)
        .map((m) => ({
          job: p.job,
          jobName: p.jobName || '공용',
          parentId: p.parent,
          parentName: p.parentName,
          skillId: m.skillId,
          skillName: m.skillName,
          note: m.note as string,
          show: m.show
        }))
    )
    .sort(
      (a, b) => a.jobName.localeCompare(b.jobName, 'ko') || a.parentId.localeCompare(b.parentId)
    )
}
