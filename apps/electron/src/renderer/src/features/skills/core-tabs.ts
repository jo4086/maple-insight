import type { FifthCore, JobCoreLists } from '../../../../shared/skill-bonds'
import type { SkillSummary } from '../../../../shared/skill-data'

/**
 * 스킬 목록 5차·6차의 하위 탭(사용자 결정 2026-12-22).
 * - 5차: 강화 코어(문서 fifth/md/enhancement-core.md의 6개) · 스킬 코어 · 공용 코어
 * - 6차: 마스터리 코어 · 스킬 코어 · 강화 코어. 공용 코어는 직업마다 계수가 달라 보류.
 * 6차 직업 jobID 안에서 skillID가 `<jobID>1500` 이상이면 스킬 코어, 미만이면 마스터리 코어.
 * 예외: 마스터리 문서에 없는 1500 아래 보이는 스킬은 스킬 코어(lists.sixthSkillExtra).
 * 6차 강화 코어는 5차 스킬 코어 이름 + 「강화」(jobID 50000).
 */
export const CORE_TABS: Record<string, readonly (readonly [string, string])[]> = {
  '5': [
    ['enhance', '강화 코어'],
    ['skill', '스킬 코어'],
    ['common', '공용 코어']
  ],
  '6': [
    ['mastery', '마스터리 코어'],
    ['skill', '스킬 코어'],
    ['enhance', '강화 코어']
  ]
}

/** 차수의 하위 탭 id(없거나 모르는 값이면 첫 탭). 하위 탭이 없는 차수면 null. */
export function coreTab(stage: string, value: string | null): string | null {
  const tabs = CORE_TABS[stage]
  if (!tabs) return null
  return tabs.find(([id]) => id === value)?.[0] ?? tabs[0][0]
}

/** 6차 직업 jobID에서 스킬 코어가 시작하는 skillID */
export const sixthSkillCoreStart = (jobId: string) => Number(jobId + '1500')

export type CoreTabRows = {
  rows: SkillSummary[]
  /** skillID → 「차수 · 직업」 칸 문구 */
  labels: Map<string, string>
  /** skillID → 마우스를 올리면 보일 코어 이름 */
  titles: Map<string, string>
}

/**
 * 5차·6차 하위 탭의 행.
 * @param jobSkills 직업의 스킬(6차 jobID 행 포함)
 * @param coreSkills 코어 jobID(40000~40005, 50000) 스킬
 * @param sixthJobIds 직업의 6차 jobID
 */
export function coreTabRows(
  stage: string,
  tab: string,
  jobSkills: SkillSummary[],
  coreSkills: SkillSummary[],
  fifthCores: FifthCore[],
  lists: JobCoreLists | undefined,
  sixthJobIds: Set<string>
): CoreTabRows {
  const labels = new Map<string, string>()
  const titles = new Map<string, string>()
  const byId = new Map(coreSkills.map((s) => [s.skillId, s]))
  const pick = (ids: string[] = [], label: string) =>
    ids.flatMap((id) => {
      const skill = byId.get(id)
      if (skill) labels.set(id, label)
      return skill ?? []
    })
  const name = CORE_TABS[stage]?.find(([id]) => id === tab)?.[1] ?? ''
  if (stage === '5') {
    if (tab === 'enhance') {
      for (const c of fifthCores) for (const id of c.skillIds) titles.set(id, c.core)
      return {
        rows: pick(
          fifthCores.flatMap((c) => c.skillIds),
          '5차 · ' + name
        ),
        labels,
        titles
      }
    }
    return {
      rows: pick(tab === 'skill' ? lists?.fifthSkill : lists?.fifthCommon, '5차 · ' + name),
      labels,
      titles
    }
  }
  if (tab === 'enhance') return { rows: pick(lists?.sixthEnhance, '6차 · ' + name), labels, titles }
  const extra = new Set(lists?.sixthSkillExtra)
  const rows = jobSkills.filter((s) => {
    if (!sixthJobIds.has(s.jobId)) return false
    const skill = extra.has(s.skillId) || Number(s.skillId) >= sixthSkillCoreStart(s.jobId)
    return tab === 'skill' ? skill : !skill
  })
  for (const s of rows) labels.set(s.skillId, '6차 · ' + name)
  return { rows, labels, titles }
}
