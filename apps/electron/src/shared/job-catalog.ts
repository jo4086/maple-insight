import type { JobMetadataFields } from './job-data'
import { isTaxonomyKey, type CustomTaxonomyOption } from './job-taxonomy-options'
import type { PendingWeaponType } from './job-weapons'

export type PromoteJobsRequest = {
  displayName: string
  affiliation: string
  race?: string
  classGroup: string[]
  stages: { jobId: string; stage: number }[]
}

export type AttachJobsRequest = {
  classKey: string
  stages: PromoteJobsRequest['stages']
}

export type PromotedClass = PromoteJobsRequest & {
  classKey: string
  race: string
  createdAt: string
  pendingFields?: Partial<JobMetadataFields>
}

export const promotionStages = [0, 1, 1.5, 2, 2.5, 3, 4, 6] as const
export type PromotionStage = (typeof promotionStages)[number]

export function isPromotionStage(value: unknown): value is PromotionStage {
  return promotionStages.some((stage) => stage === value)
}

type StageError =
  'duplicate-stage' | 'invalid-stage' | 'invalid-job-id' | 'duplicate-job-id' | 'already-promoted'

export type PromotionError =
  StageError | 'invalid-request' | 'missing-display-name' | 'missing-stage-4'

export type AttachmentError = StageError | 'invalid-request' | 'unknown-class' | 'stage-taken'

export function validateAttachment(
  value: unknown,
  promotedClasses: readonly Pick<PromotedClass, 'classKey' | 'stages'>[],
  exclusiveOwners = promotedClasses
): AttachmentError[] {
  if (!value || typeof value !== 'object') return ['invalid-request']
  const { classKey, stages } = value as Partial<AttachJobsRequest>
  if (typeof classKey !== 'string' || !Array.isArray(stages) || !stages.length)
    return ['invalid-request']

  const target = promotedClasses.find((item) => item.classKey === classKey)
  if (!target) return ['unknown-class']
  const errors = new Set<AttachmentError>(
    validateStages(
      stages,
      exclusiveOwners.includes(target) ? exclusiveOwners : [...exclusiveOwners, target]
    )
  )
  const taken = new Set(target.stages.map(({ stage }) => stage))
  if (stages.some((entry) => taken.has(entry?.stage))) errors.add('stage-taken')
  return [...errors]
}

export function validatePromotion(
  value: unknown,
  promotedClasses: readonly Pick<PromotedClass, 'stages'>[] = []
): PromotionError[] {
  if (!value || typeof value !== 'object') return ['invalid-request']
  const { displayName, affiliation, race, classGroup, stages } =
    value as Partial<PromoteJobsRequest>
  if (
    typeof affiliation !== 'string' ||
    (Object.hasOwn(value, 'race') && race !== '' && !isTaxonomyKey(race)) ||
    !Array.isArray(classGroup) ||
    !Array.from(classGroup).every((label) => typeof label === 'string' && label.trim()) ||
    new Set(classGroup).size !== classGroup.length ||
    !Array.isArray(stages)
  )
    return ['invalid-request']

  const errors = new Set<PromotionError>()
  if (typeof displayName !== 'string' || !displayName.trim()) errors.add('missing-display-name')
  if (!stages.some((entry) => entry?.stage === 4)) errors.add('missing-stage-4')

  return [...errors, ...validateStages(stages, promotedClasses)]
}

function validateStages(
  stages: PromoteJobsRequest['stages'],
  promotedClasses: readonly Pick<PromotedClass, 'stages'>[]
): StageError[] {
  const errors = new Set<StageError>()
  const seenIds = new Set<string>()
  const seenStages = new Set<number>()
  const promotedIds = new Set(
    promotedClasses.flatMap((item) => item.stages.map(({ jobId }) => jobId))
  )
  for (const entry of Array.from(stages)) {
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

export type PendingJobEdit = {
  expectedRevision: number
  fields: Partial<JobMetadataFields>
}

export type JobCatalog = {
  schemaVersion: 7
  acknowledgedJobChanges: string[]
  pendingConfirmations: Record<string, boolean>
  pendingKeyChanges: Record<string, string>
  pendingEdits: Record<string, PendingJobEdit>
  migratedJobRecords: { id: string; skippedClassName?: string }[]
  pendingAttachments: AttachJobsRequest[]
  pendingDeactivations: string[]
  pendingWeaponTypes: PendingWeaponType[]
  customAffiliations: CustomTaxonomyOption[]
  customRaces: CustomTaxonomyOption[]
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

export const jobClassKeyPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
export const temporaryJobClassKeyPattern =
  /^app-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const isJobClassKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)

export function jobCatalogEntry<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}
