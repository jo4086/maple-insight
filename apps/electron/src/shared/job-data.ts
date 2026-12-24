import {
  classGroupStatMetaMap,
  specialStatClassMetaMap,
  type SpecialStatClassName,
  type ClassGroup
} from '@maple/data-core'

import type { TaxonomyOption } from './job-taxonomy-options'

export type JobSummary = {
  jobId: string
  jobName: string
}

export type JobAdvancement = JobSummary & {
  stage: 0 | 1 | 1.5 | 2 | 2.5 | 3 | 4 | 6
  displayName?: string
  requiresReview: boolean
}

export type JobGroup = {
  classKey: string
  representativeJobId: string
  representativeName: string
  representativeUnavailable?: boolean
  advancements: JobAdvancement[]
  databaseRevision?: number
  databaseMetadata?: JobMetadataFields
  appClass?: boolean
  confirmed?: boolean
  confirmationMissing?: string[]
  pendingClassKey?: string
  attachmentStages?: { jobId: string; stage: number }[]
} & (
  | { source: 'taxonomy' }
  | { source: 'catalog' | 'database'; affiliation: string; classGroup: string[]; race?: string }
)

export type JobMetadataFields = Pick<
  JobDraft,
  | 'englishName'
  | 'classGroup'
  | 'affiliation'
  | 'race'
  | 'mainStat'
  | 'subStat'
  | 'primaryWeapons'
  | 'secondaryWeapons'
> & { race: string; displayName: string }

export const jobStats = ['STR', 'LUK', 'INT', 'DEX', 'HP'] as const

export type JobStat = (typeof jobStats)[number]

const jobStatSet = new Set<string>(jobStats)

export function parseJobStats(value: string): JobStat[] | null {
  if (value === '') return []
  const stats = value.split(',').map((stat) => stat.trim())
  if (stats.some((stat) => !jobStatSet.has(stat)) || new Set(stats).size !== stats.length)
    return null
  return stats as JobStat[]
}

export function formatJobStats(stats: readonly JobStat[]): string {
  return stats.join(', ')
}

export function defaultJobStats(name: string, groups: readonly string[]) {
  const special = Object.hasOwn(specialStatClassMetaMap, name)
    ? specialStatClassMetaMap[name as SpecialStatClassName]
    : undefined
  if (special)
    return { mainStat: formatJobStats(special.mainStat), subStat: formatJobStats(special.subStat) }
  const defaults = groups.flatMap((group) =>
    Object.hasOwn(classGroupStatMetaMap, group) ? [classGroupStatMetaMap[group as ClassGroup]] : []
  )
  return {
    mainStat: formatJobStats([...new Set(defaults.map(({ mainStat }) => mainStat))]),
    subStat: formatJobStats([...new Set(defaults.map(({ subStat }) => subStat))])
  }
}

export type WeaponTypeOption = {
  key: string
  category: 'weapon' | 'subWeapon'
  part: string
  classGroupKeys: string[]
  allowedJobIds?: string[]
  handType: string | null
  weaponConstant: string | null
}

export type NewWeaponType = {
  key: string
  category: 'weapon' | 'subWeapon'
  part: string
  englishName: string
  attackSpeed?: number | null
  classGroupKeys: string[]
  allowedJobIds?: string[]
  handType: string | null
  weaponConstant: string | null
}

export function migrateClassGroups(value: string | string[]): string[] {
  return typeof value === 'string' ? (value ? [value] : []) : value
}

export type JobDraft = {
  displayName?: string
  classKey?: string
  jobId: string
  jobName: string
  englishName: string
  classGroup: string[]
  affiliation: string
  race?: string
  mainStat: string
  subStat: string
  primaryWeapons: string[]
  secondaryWeapons: string[]
  newWeaponTypes: NewWeaponType[]
  advancementJobIds?: string[]
  revision: number
  pendingDbEdit?: boolean
}

export type JobChanges = {
  previousVersion: string
  added: string[]
  removed: string[]
  renamed: { jobId: string; oldName: string; jobName: string }[]
}
export type JobDataSnapshot = {
  jobChanges?: JobChanges | null
  missingGameData?: boolean
  comparisonFailed?: boolean
  jobs: JobSummary[]
  jobGroups: JobGroup[]
  weaponTypes: WeaponTypeOption[]
  drafts: JobDraft[]
  skippedWorkbenchEdits?: string[]
  databaseFallback?: boolean
  taxonomy?: Record<'affiliation' | 'race', TaxonomyOption[]>
}

/** 스킬 페이지용 직업 목록: 직업 그룹과 소속 · 종족만(버전별 로컬 캐시, main skill-job-cache.ts) */
export type SkillJobList = Pick<JobDataSnapshot, 'jobGroups' | 'taxonomy'>

export type SaveJobDraftRequest = {
  version: string
  classKey: string
  draft: JobDraft
}

export type CopySelectedJobDraftRecoveryRequest = {
  version: string
  recoveryId: string
  sourceSha256: string
  jobId: string
}

export type CopySelectedJobDraftRecoveryResult = {
  changeSetId: string
  recordId: string
  revision: number
}

export type JobDraftRecoveryPreview = {
  recoveryId: string | null
  sourceSha256: string | null
  drafts: {
    jobId: string
    jobName: string
    revision: number
    proposedAfter: {
      englishName: string
      classGroup: string[]
      affiliation: string
      race?: string
      mainStat: string
      subStat: string
      primaryWeapons: string[]
      secondaryWeapons: string[]
    }
    excluded: {
      jobName: string
      newWeaponTypes: NewWeaponType[]
      advancementJobIds: { present: boolean; value: string[] | null }
    }
    blockedForCopy: boolean
    blockingNewWeaponTypeKeys: string[]
  }[]
}
