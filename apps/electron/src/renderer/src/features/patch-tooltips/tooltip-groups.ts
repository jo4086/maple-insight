import type { JobGroup } from '../../../../shared/job-data'
import type { TooltipImage } from '../../../../shared/patch-tooltips'

export type SkillInfo = { name: string; hyper: boolean }
export type TooltipEntry = TooltipImage & { name: string | null }
export type TooltipStage = { stage: string; label: string; items: TooltipEntry[] }
export type TooltipGroup = { job: string; count: number; stages: TooltipStage[] }

/** 스킬 ID의 끝 4자리를 뺀 앞부분이 jobID다(1121015 → 112, 400011112 → 40001). */
export const jobIdOf = (skillId: string): string => skillId.slice(0, -4) || '0'

const ORDER = ['0', '1', '1.5', '2', '2.5', '3', '4', 'hyper', '5', '6', '']

const label = (stage: string): string =>
  stage === 'hyper' ? '하이퍼' : stage === '' ? '' : `${stage}차`

/**
 * 패치 툴팁 목록을 직업 → 차수로 묶는다.
 * - 직업 데이터의 전직 단계(advancements)에 있는 jobID는 그 대표 직업(예: 히어로) 아래 차수로 넣는다.
 *   1차처럼 여러 직업이 함께 쓰는 jobID(100 검사)는 해당 직업마다 넣는다.
 * - 하이퍼 표시가 있는 스킬은 「하이퍼」로 둔다.
 * - 직업에 속하지 않는 것(5차 공용 · 6차 공용 · 기타)은 파일 이름의 직업 표기로 따로 묶고 차수를 나누지 않는다.
 */
export function groupTooltips(
  images: TooltipImage[],
  jobGroups: readonly JobGroup[],
  skills: ReadonlyMap<string, SkillInfo>
): TooltipGroup[] {
  const owners = new Map<string, { job: string; stage: string }[]>()
  for (const group of jobGroups)
    for (const { jobId, stage } of group.advancements) {
      const list = owners.get(jobId) ?? []
      list.push({ job: group.representativeName, stage: String(stage) })
      owners.set(jobId, list)
    }

  const groups = new Map<string, Map<string, TooltipEntry[]>>()
  const add = (job: string, stage: string, entry: TooltipEntry): void => {
    const stages = groups.get(job) ?? new Map<string, TooltipEntry[]>()
    groups.set(job, stages)
    stages.set(stage, [...(stages.get(stage) ?? []), entry])
  }

  for (const image of images) {
    const info = skills.get(image.skillId)
    const entry: TooltipEntry = { ...image, name: info?.name ?? null }
    const found = owners.get(jobIdOf(image.skillId))
    if (found) for (const { job, stage } of found) add(job, info?.hyper ? 'hyper' : stage, entry)
    else add(image.job ?? '기타', '', entry)
  }

  // 직업 데이터 순서(모험가 → 시그너스 …)를 따르고, 직업에 속하지 않는 묶음은 뒤에 둔다
  const order = jobGroups.map((group) => group.representativeName)
  const rank = (job: string): number => {
    const at = order.indexOf(job)
    return at < 0 ? order.length : at
  }
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'ko'))
    .map(([job, stages]) => {
      const list = [...stages]
        .sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
        .map(([stage, items]) => ({ stage, label: label(stage), items }))
      return { job, count: list.reduce((sum, s) => sum + s.items.length, 0), stages: list }
    })
}
