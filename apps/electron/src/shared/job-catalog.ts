export type PromoteJobsRequest = {
  displayName: string
  affiliation: string
  classGroup: string
  stages: { jobId: string; stage: number }[]
}

export type PromotedClass = PromoteJobsRequest & {
  classKey: string
  createdAt: string
}

export const promotionStages = [0, 1, 1.5, 2, 2.5, 3, 4, 6] as const
export type PromotionStage = (typeof promotionStages)[number]

export function isPromotionStage(value: unknown): value is PromotionStage {
  return promotionStages.some((stage) => stage === value)
}

export type PromotionError =
  | 'invalid-request'
  | 'missing-display-name'
  | 'missing-stage-4'
  | 'duplicate-stage'
  | 'invalid-stage'
  | 'invalid-job-id'
  | 'duplicate-job-id'
  | 'already-promoted'

export function validatePromotion(
  value: unknown,
  promotedClasses: readonly PromotedClass[] = []
): PromotionError[] {
  if (!value || typeof value !== 'object') return ['invalid-request']
  const { displayName, affiliation, classGroup, stages } = value as Partial<PromoteJobsRequest>
  if (typeof affiliation !== 'string' || typeof classGroup !== 'string' || !Array.isArray(stages))
    return ['invalid-request']

  const errors = new Set<PromotionError>()
  if (typeof displayName !== 'string' || !displayName.trim()) errors.add('missing-display-name')
  if (!stages.some((entry) => entry?.stage === 4)) errors.add('missing-stage-4')

  const seenIds = new Set<string>()
  const seenStages = new Set<number>()
  const promotedIds = new Set(
    promotedClasses.flatMap((item) => item.stages.map(({ jobId }) => jobId))
  )
  for (const entry of stages) {
    if (!isPromotionStage(entry?.stage)) errors.add('invalid-stage')
    else if (seenStages.has(entry.stage)) errors.add('duplicate-stage')
    else seenStages.add(entry.stage)

    if (!isCatalogJobId(entry?.jobId)) errors.add('invalid-job-id')
    else {
      if (seenIds.has(entry.jobId)) errors.add('duplicate-job-id')
      if (promotedIds.has(entry.jobId)) errors.add('already-promoted')
      seenIds.add(entry.jobId)
    }
  }
  return [...errors]
}

export type JobCatalog = {
  schemaVersion: 1
  hiddenJobIds: string[]
  promotedClasses: PromotedClass[]
}

export type SetJobsHiddenRequest = {
  jobIds: string[]
  hidden: boolean
}

/** jobID를 숫자 순으로 비교한다. 숫자가 같으면(예: '0'과 '000') 문자열로 비교한다. */
export function compareJobIds(a: string, b: string): number {
  return Number(a) - Number(b) || a.localeCompare(b)
}

export function isCatalogJobId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,5}$/.test(value)
}
