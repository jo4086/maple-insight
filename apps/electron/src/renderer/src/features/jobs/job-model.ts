import { allClassKeys, classifyJobId } from '@maple/data-core'

import { jobClassKeyPattern, type PromotedClass } from '../../../../shared/job-catalog'
import {
  defaultJobStats,
  parseJobStats,
  type JobDataSnapshot,
  type JobDraft,
  type JobGroup,
  type JobSummary,
  type WeaponTypeOption
} from '../../../../shared/job-data'
import { weaponClassGroups } from '../../../../shared/job-weapons'
import type { RawDataComparison, RawDataRecord } from '../../../../shared/raw-data-diff'

export const classGroups = weaponClassGroups.map(({ label }) => label)
export type JobFilters = {
  classGroups: string[]
  affiliations: string[]
  search: string
}

export const emptyJobFilters = (): JobFilters => ({
  classGroups: [],
  affiliations: [],
  search: ''
})

export type NewJobNotice = {
  baseVersion: string
  jobs: JobSummary[]
}

export { weaponClassGroups }

export function mergeSavedDraft(current: JobDraft, saved: JobDraft): JobDraft {
  return { ...current, revision: saved.revision }
}

export function withPersistedRevision(draft: JobDraft, revision: number): JobDraft {
  return { ...draft, revision }
}

export function jobDraftForSave(draft: JobDraft, revision = draft.revision): JobDraft {
  const {
    advancementJobIds: _advancementJobIds,
    pendingDbEdit: _pendingDbEdit,
    ...editable
  } = draft
  return { ...editable, newWeaponTypes: [], revision }
}

export function rebaseJobDraft(before: JobDraft, edited: JobDraft, latest: JobDraft): JobDraft {
  const rebased = { ...latest }
  const fields = [
    'displayName',
    'classKey',
    'englishName',
    'classGroup',
    'affiliation',
    'race',
    'mainStat',
    'subStat',
    'primaryWeapons',
    'secondaryWeapons'
  ] as const
  for (const field of fields) {
    if (
      edited[field] !== undefined &&
      JSON.stringify(before[field]) !== JSON.stringify(edited[field])
    )
      Object.assign(rebased, { [field]: edited[field] })
  }
  return rebased
}

export function jobsWithDrafts(jobs: JobSummary[], drafts: JobDraft[]): JobSummary[] {
  const byId = new Map(jobs.map((job) => [job.jobId, job]))
  for (const draft of drafts) {
    if (!byId.has(draft.jobId))
      byId.set(draft.jobId, { jobId: draft.jobId, jobName: draft.jobName })
  }
  return [...byId.values()]
}

// Compares editable values only: drafts built in the renderer and drafts returned by
// main differ in key order and optional fields, so whole-object JSON is not stable.
function comparableDraft(draft: JobDraft): unknown[] {
  return [
    draft.jobId,
    draft.displayName,
    draft.classKey,
    draft.englishName,
    draft.classGroup,
    draft.affiliation,
    draft.race ?? '',
    draft.mainStat,
    draft.subStat,
    draft.primaryWeapons,
    draft.secondaryWeapons,
    draft.newWeaponTypes,
    draft.revision
  ]
}

export function jobDraftChanged(before: JobDraft, after: JobDraft): boolean {
  return JSON.stringify(comparableDraft(before)) !== JSON.stringify(comparableDraft(after))
}

export function shouldConfirmInlineNavigation(changed: boolean, saving: boolean): boolean {
  return changed || saving
}

export function isStaleJobDraftError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /stale job db revision/i.test(message)
}

/**
 * 무기 선택 후보를 고른다. 직업군이 정해져 있으면 그 직업군 무기와 직업군 제한이 없는 무기만 남긴다.
 * showAll이면 직업군과 관계없이 분류(category)만 맞춘다.
 */
export function weaponCandidates(
  options: readonly WeaponTypeOption[],
  category: WeaponTypeOption['category'],
  classGroup: readonly string[],
  showAll: boolean,
  classKey?: string
): WeaponTypeOption[] {
  const keys = weaponClassGroups
    .filter(({ label }) => classGroup.includes(label))
    .map(({ key }) => key)
  return options.filter(
    (option) =>
      option.category === category &&
      (showAll ||
        (option.allowedJobIds?.length
          ? Boolean(classKey && option.allowedJobIds.includes(classKey))
          : !keys.length ||
            option.classGroupKeys.length === 0 ||
            keys.some((key) => option.classGroupKeys.includes(key))))
  )
}

export function weaponOptionLabel(option: WeaponTypeOption): string {
  return option.part || option.key
}

export function olderVersions(current: string, versions: string[]): string[] {
  return versions
    .filter(
      (version) =>
        version !== current && version.localeCompare(current, undefined, { numeric: true }) < 0
    )
    .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }))
}

const knownClassKeys = new Set<string>(allClassKeys)

export function prefillEnglishName(englishName: string, classKey?: string): string {
  if (englishName || !classKey || !knownClassKeys.has(classKey)) return englishName
  return classKey
    .split('-')
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ')
}

export const emptyJobDraft = (job: JobSummary, classKey?: string): JobDraft => ({
  jobId: job.jobId,
  jobName: job.jobName,
  englishName: prefillEnglishName('', classKey),
  classGroup: [],
  affiliation: '',
  mainStat: '',
  subStat: '',
  primaryWeapons: [],
  secondaryWeapons: [],
  newWeaponTypes: [],
  revision: 0
})

export function editableJobGroup(snapshot: JobDataSnapshot | null, jobId: string) {
  if (!snapshot?.jobs.some((job) => job.jobId === jobId)) return undefined
  const group = snapshot.jobGroups.find(({ representativeJobId }) => representativeJobId === jobId)
  return group?.source === 'catalog' || group?.databaseRevision !== undefined ? group : undefined
}

export function canEditJobClassKey(group: JobGroup | undefined): boolean {
  return Boolean(group && !group.confirmed && (group.appClass || group.source === 'catalog'))
}

export function draftForGroup(job: JobSummary, group?: JobGroup | null): JobDraft {
  const draft = {
    ...emptyJobDraft(job, group?.classKey),
    classKey: group?.pendingClassKey ?? group?.classKey,
    displayName: group?.representativeName ?? job.jobName,
    revision: group?.databaseRevision ?? 0
  }
  if (group?.databaseMetadata)
    return { ...draft, ...group.databaseMetadata, displayName: group.representativeName }
  if (group && group.source !== 'taxonomy') {
    return {
      ...draft,
      ...defaultJobStats(group.representativeName, group.classGroup),
      affiliation: group.affiliation,
      classGroup: group.classGroup,
      race: group.race ?? ''
    }
  }
  if (group?.source === 'taxonomy') {
    const classification = classifyJobId(group.representativeJobId)
    if (classification.kind === 'job') {
      const groups = [classification.classGroup ?? []].flat().flatMap((key) => {
        const group = weaponClassGroups.find((group) => group.key === key)
        return group ? [group.label] : []
      })
      return {
        ...draft,
        ...defaultJobStats(group.representativeName, groups),
        classGroup: groups,
        affiliation:
          group.representativeJobId === '5112' ? '시그너스 기사단' : classification.prefixLabel
      }
    }
  }
  return draft
}

function matchesDraftFilters(draft: JobDraft | undefined, filters: JobFilters): boolean {
  const matchesClass =
    filters.classGroups.length === 0 ||
    (draft ? draft.classGroup.some((group) => filters.classGroups.includes(group)) : false)
  const matchesAffiliation =
    filters.affiliations.length === 0 ||
    (draft ? filters.affiliations.includes(draft.affiliation) : false)
  return matchesClass && matchesAffiliation
}

const classGroupLabels = {
  novice: '초보자',
  warrior: '전사',
  mage: '마법사',
  archer: '궁수',
  thief: '도적',
  pirate: '해적'
} as const

const affiliationLabels = new Set([
  '모험가',
  '시그너스 기사단',
  '영웅',
  '레지스탕스',
  '노바',
  '레프',
  '아니마'
])

function matchesGroupFilters(
  representativeJobId: string,
  draft: JobDraft | undefined,
  filters: JobFilters
): boolean {
  const isMikhail = representativeJobId === '5112'
  if (draft) {
    return matchesDraftFilters(
      isMikhail ? { ...draft, affiliation: '시그너스 기사단' } : draft,
      filters
    )
  }

  const classification = classifyJobId(representativeJobId)
  if (classification.kind !== 'job') return matchesDraftFilters(undefined, filters)

  const classGroups = classification.classGroup
    ? (Array.isArray(classification.classGroup)
        ? classification.classGroup
        : [classification.classGroup]
      ).map((classGroup) => classGroupLabels[classGroup])
    : []
  const affiliation = isMikhail
    ? '시그너스 기사단'
    : affiliationLabels.has(classification.prefixLabel)
      ? classification.prefixLabel
      : undefined
  const matchesClass =
    filters.classGroups.length === 0 ||
    classGroups.some((classGroup) => filters.classGroups.includes(classGroup))
  const matchesAffiliation =
    filters.affiliations.length === 0 ||
    (affiliation ? filters.affiliations.includes(affiliation) : false)
  return matchesClass && matchesAffiliation
}

export function filterJobs(
  jobs: JobSummary[],
  drafts: JobDraft[],
  filters: JobFilters
): JobSummary[] {
  const draftsById = new Map(drafts.map((draft) => [draft.jobId, draft]))
  const query = filters.search.trim().toLocaleLowerCase()

  return jobs.filter((job) => {
    const draft = draftsById.get(job.jobId)
    const matchesSearch =
      !query ||
      job.jobId.toLocaleLowerCase().includes(query) ||
      job.jobName.toLocaleLowerCase().includes(query) ||
      draft?.englishName.toLocaleLowerCase().includes(query)
    return Boolean(matchesSearch && matchesDraftFilters(draft, filters))
  })
}

export function filterJobGroups(
  groups: JobGroup[],
  drafts: JobDraft[],
  filters: JobFilters
): JobGroup[] {
  const draftsById = new Map(drafts.map((draft) => [draft.jobId, draft]))
  const query = filters.search.trim().toLocaleLowerCase()

  return groups.filter((group) => {
    const representativeDraft = draftsById.get(group.representativeJobId)
    const matchesSearch =
      !query ||
      group.representativeName.toLocaleLowerCase().includes(query) ||
      (representativeDraft?.englishName ?? group.databaseMetadata?.englishName)
        ?.toLocaleLowerCase()
        .includes(query) ||
      group.advancements.some(
        (job) =>
          job.jobId.toLocaleLowerCase().includes(query) ||
          job.jobName.toLocaleLowerCase().includes(query)
      )
    return Boolean(
      matchesSearch &&
      (group.source !== 'taxonomy'
        ? matchesDraftFilters(
            representativeDraft ??
              draftForGroup(
                { jobId: group.representativeJobId, jobName: group.representativeName },
                group
              ),
            filters
          )
        : matchesGroupFilters(group.representativeJobId, representativeDraft, filters))
    )
  })
}

export function fallbackJobs(
  jobs: JobSummary[],
  groups: JobGroup[],
  drafts: JobDraft[]
): JobSummary[] {
  const representedJobIds = new Set(
    groups.flatMap((group) => group.advancements.map((job) => job.jobId))
  )
  const representativeJobIds = new Set(groups.map((group) => group.representativeJobId))
  const promotedIds = new Set(
    groups
      .filter(({ source }) => source === 'catalog')
      .flatMap(({ advancements }) => advancements.map(({ jobId }) => jobId))
  )
  const byId = new Map(
    jobs.filter((job) => !representedJobIds.has(job.jobId)).map((job) => [job.jobId, job])
  )

  for (const draft of drafts) {
    if (
      !representativeJobIds.has(draft.jobId) &&
      !promotedIds.has(draft.jobId) &&
      !byId.has(draft.jobId)
    ) {
      byId.set(draft.jobId, { jobId: draft.jobId, jobName: draft.jobName })
    }
  }

  return [...byId.values()]
}

export function validateJobDraft(draft: JobDraft): string[] {
  const errors: string[] = []
  const numericId = /^\d+$/.test(draft.jobId)
  const userId = /^\d{1,5}$/.test(draft.jobId)
  const systemId = numericId && Number(draft.jobId) >= 800000

  if (!numericId || (!userId && !systemId)) errors.push('jobID는 유효한 숫자 문자열이어야 합니다.')
  if (!draft.jobName.trim()) errors.push('직업 이름을 입력하세요.')
  if (draft.displayName !== undefined && !draft.displayName.trim())
    errors.push('한글명을 입력하세요.')
  if (draft.classKey !== undefined && !jobClassKeyPattern.test(draft.classKey))
    errors.push('Key는 소문자로 시작하고 소문자, 숫자, 하이픈만 사용할 수 있습니다.')
  if (!draft.englishName.trim()) errors.push('영문 이름을 입력하세요.')
  if (!draft.classGroup.length) errors.push('직업군을 선택하세요.')
  if (!draft.affiliation.trim()) errors.push('소속을 선택하세요.')
  if (!draft.mainStat.trim()) errors.push('주스탯을 입력하세요.')
  else if (parseJobStats(draft.mainStat) === null)
    errors.push('주스탯은 STR, LUK, INT, DEX, HP를 중복 없이 입력하세요.')
  if (parseJobStats(draft.subStat) === null)
    errors.push('부스탯은 STR, LUK, INT, DEX, HP를 중복 없이 입력하세요.')
  return errors
}

export function attachmentTargets(groups: readonly JobGroup[]) {
  return groups
    .filter(({ source }) => source === 'database')
    .map((group) => ({
      classKey: group.classKey,
      displayName: group.representativeName,
      stages: group.attachmentStages ?? group.advancements,
      appClass: group.appClass
    }))
}

export function occupiedAttachmentStages(
  classKey: string,
  promotedClasses: readonly Pick<PromotedClass, 'classKey' | 'stages'>[]
): Set<number> {
  return new Set(
    promotedClasses.find((item) => item.classKey === classKey)?.stages.map(({ stage }) => stage)
  )
}

function rawJob(record: RawDataRecord): JobSummary | null {
  const jobId = record.jobID
  const jobName = record.jobName
  return typeof jobId === 'string' && /^\d{1,5}$/.test(jobId) && typeof jobName === 'string'
    ? { jobId, jobName }
    : null
}

export function newJobsFromComparison(comparison: RawDataComparison | null): JobSummary[] {
  if (!comparison || comparison.filename !== 'ms_job.json') return []
  return comparison.add.flatMap((record) => {
    const job = rawJob(record)
    return job ? [job] : []
  })
}

export function jobEditPath(jobId: string): string {
  return `/class/edit/${encodeURIComponent(jobId)}`
}

export function decodeJobId(value: string | undefined): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return ''
  }
}
