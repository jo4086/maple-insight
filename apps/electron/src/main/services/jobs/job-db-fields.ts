import { isDeepStrictEqual } from 'node:util'

import {
  getJobClassConfirmationMissing,
  type JobClassChanges,
  type JobClassInput
} from '@maple/db/admin'

import {
  isPromotionStage,
  type JobCatalog,
  type PromotedClass,
  type PromoteJobsRequest
} from '../../../shared/job-catalog'
import { defaultJobStats, migrateClassGroups, parseJobStats } from '../../../shared/job-data'
import { isTaxonomyKey, type TaxonomyOption } from '../../../shared/job-taxonomy-options'
import { weaponClassGroups, type PendingWeaponType } from '../../../shared/job-weapons'
import type { JobMetadataRecord } from '../workbench/edit-workbench'

import type { databaseJobMetadata } from './database-job-groups'
import type { JobClassDatabase } from './job-db-repository'

export type JobDbMetadata = ReturnType<typeof databaseJobMetadata>

export function catalogAdds(
  options: JobClassDatabase['races'],
  pending: JobCatalog['customRaces']
) {
  const start = Math.max(-1, ...options.map(({ sortOrder }) => sortOrder)) + 1
  return pending.map(({ key, label }, index) => {
    if (!isTaxonomyKey(key))
      throw new Error(`DB에서 사용할 수 없는 소속·종족 key입니다. ${label} (${key})`)
    return { key, label, sortOrder: start + index }
  })
}

export function advancementInputs(
  stages: PromoteJobsRequest['stages']
): JobClassInput['advancements'] {
  return stages
    .map(({ jobId, stage }) => {
      if (!isPromotionStage(stage))
        throw new Error(`유효하지 않은 전직 단계입니다. ${jobId} (${stage})`)
      return { jobId, stage }
    })
    .sort((a, b) => a.stage - b.stage)
}

export function weaponTypeInput(
  weapon: PendingWeaponType
): NonNullable<JobClassChanges['weaponTypes']>[number] {
  const {
    key,
    part,
    category,
    classGroupKeys,
    allowedJobIds = [],
    handType,
    weaponConstant,
    attackSpeed = null
  } = weapon
  const base = {
    part: part.trim(),
    normalizedPart: part.replace(/\s+/gu, ''),
    classGroupKeys,
    availabilityMode: allowedJobIds.length ? ('job_ids' as const) : ('class_groups' as const),
    allowedJobIds,
    isDedicated: false
  }
  if (category === 'weapon') {
    if ((handType !== 'oneHanded' && handType !== 'twoHanded') || !weaponConstant) {
      throw new Error(`주무기의 손 타입과 무기 상수가 필요합니다. ${part}`)
    }
    return { key, weaponType: { ...base, category, handType, weaponConstant, attackSpeed } }
  }
  return {
    key,
    weaponType: { ...base, category, handType: null, weaponConstant: null, attackSpeed: null }
  }
}

function statValues(value: string): string[] {
  const stats = parseJobStats(value)
  if (!stats) throw new Error(`유효하지 않은 스탯입니다. ${value}`)
  return stats
}

export function metadataInput(
  metadata: JobDbMetadata,
  options: Record<'affiliations' | 'races', readonly TaxonomyOption[]>,
  pendingWeapons: Map<string, string>
): Omit<JobClassInput, 'key' | 'source' | 'displayName' | 'advancements'> {
  const affiliationKey = options.affiliations.find(
    ({ label }) => label === metadata.affiliation
  )?.key
  if (metadata.affiliation && !affiliationKey)
    throw new Error(`등록된 소속을 찾을 수 없습니다. ${metadata.affiliation}`)
  if (metadata.race && !options.races.some(({ key }) => key === metadata.race)) {
    throw new Error(`등록된 종족을 찾을 수 없습니다. ${metadata.race}`)
  }
  const weapons: JobClassInput['weapons'] = []
  for (const slot of ['primary', 'secondary'] as const) {
    for (const key of metadata[`${slot}Weapons`]) {
      const pendingKey = pendingWeapons.get(key)
      if (!pendingKey && !/^[1-9]\d*$/.test(key))
        throw new Error(`등록된 무기를 찾을 수 없습니다. ${key}`)
      const reference = pendingKey ? { pendingKey } : { weaponTypeId: BigInt(key) }
      weapons.push({ ...reference, slot, sortOrder: weapons.length })
    }
  }
  const classGroupKeys = metadata.classGroup.map((label) => {
    const group = weaponClassGroups.find((group) => group.label === label || group.key === label)
    if (!group) throw new Error(`등록된 직업군을 찾을 수 없습니다. ${label}`)
    return group.key
  })
  if (new Set(classGroupKeys).size !== classGroupKeys.length)
    throw new Error('직업군이 중복되었습니다.')
  return {
    englishName: metadata.englishName.trim() || null,
    classGroupKeys,
    affiliationKey: affiliationKey ?? null,
    raceKey: metadata.race || null,
    mainStats: statValues(metadata.mainStat),
    subStats: statValues(metadata.subStat),
    weapons
  }
}

export function normalizedMetadata(
  record: JobMetadataRecord,
  race: string,
  displayName: string
): JobDbMetadata {
  const { after } = record
  return {
    ...after,
    displayName,
    englishName: after.englishName.trim(),
    classGroup: migrateClassGroups(after.classGroup).map(
      (value) => weaponClassGroups.find(({ key }) => key === value)?.label ?? value
    ),
    race: after.race ?? race,
    mainStat: statValues(after.mainStat).join(', '),
    subStat: statValues(after.subStat).join(', ')
  }
}

export function promotedJobMetadata(created: PromotedClass): JobDbMetadata {
  return {
    displayName: created.displayName,
    englishName: '',
    classGroup: created.classGroup,
    affiliation: created.affiliation,
    race: created.race,
    ...defaultJobStats(created.displayName, created.classGroup),
    primaryWeapons: [],
    secondaryWeapons: []
  }
}

export function changedJobFields(
  before: JobDbMetadata,
  after: JobDbMetadata
): Partial<JobDbMetadata> {
  return Object.fromEntries(
    (Object.keys(before) as (keyof JobDbMetadata)[])
      .filter((field) => !isDeepStrictEqual(before[field], after[field]))
      .map((field) => [field, after[field]])
  )
}

export function jobConfirmationMissing(
  key: string,
  metadata: JobDbMetadata,
  stages: readonly { jobId: string; stage: number }[],
  affiliations: readonly TaxonomyOption[]
): string[] {
  return getJobClassConfirmationMissing({
    key,
    displayName: metadata.displayName,
    englishName: metadata.englishName,
    advancements: stages,
    classGroupKeys: metadata.classGroup.flatMap((label) => {
      const group = weaponClassGroups.find((item) => item.label === label || item.key === label)
      return group ? [group.key] : []
    }),
    affiliationKey: affiliations.find(({ label }) => label === metadata.affiliation)?.key ?? null,
    mainStats: parseJobStats(metadata.mainStat) ?? []
  })
}
