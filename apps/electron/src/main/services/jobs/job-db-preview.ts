import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import type { JobClassChanges } from '@maple/db/admin'

import type { JobCatalog } from '../../../shared/job-catalog'
import { defaultJobStats } from '../../../shared/job-data'
import type { JobDbPreview } from '../../../shared/job-db'
import { weaponClassGroups } from '../../../shared/job-weapons'
import type { JobMetadataRecord, ListJobMetadataRecordsOptions } from '../workbench/edit-workbench'

import { databaseJobMetadata } from './database-job-groups'
import {
  advancementInputs,
  catalogAdds,
  metadataInput,
  normalizedMetadata,
  weaponTypeInput,
  type JobDbMetadata
} from './job-db-fields'
import type { JobClassDatabase } from './job-db-repository'

export type WorkbenchJobRecords = {
  options: ListJobMetadataRecordsOptions
  records: JobMetadataRecord[]
}

type WorkbenchUpdate = {
  options: ListJobMetadataRecordsOptions
  record: JobMetadataRecord
  classKey: string
}

type Change = JobDbPreview['changes'][number]

const fieldLabels: Record<keyof JobDbMetadata, string> = {
  englishName: '영문명',
  classGroup: '직업군',
  affiliation: '소속',
  race: '종족',
  mainStat: '주스탯',
  subStat: '부스탯',
  primaryWeapons: '주무기',
  secondaryWeapons: '보조무기'
}

export function buildJobDbPlan(
  database: JobClassDatabase,
  catalog: JobCatalog,
  workbenches: WorkbenchJobRecords[],
  weaponNames = new Map<string, string>()
) {
  const affiliations = catalogAdds(database.affiliations, catalog.customAffiliations)
  const races = catalogAdds(database.races, catalog.customRaces)
  const weaponTypes = catalog.pendingWeaponTypes.map(weaponTypeInput)
  const pendingWeapons = new Map(weaponTypes.map(({ key }) => [`pending:${key}`, key]))
  const options = {
    affiliations: [...database.affiliations, ...affiliations],
    races: [...database.races, ...races]
  }
  const classes = new Map(database.classes.map((row) => [row.key, row]))
  const deactivations = catalog.pendingDeactivations.toSorted().map((key) => {
    const row = classes.get(key)
    if (!row?.active || row.source !== 'app')
      throw new Error(`내릴 앱 직업을 찾을 수 없습니다. ${key}`)
    return { key, expectedRevision: row.revision }
  })
  const deactivated = new Set(deactivations.map(({ key }) => key))
  const newClasses = new Map(catalog.promotedClasses.map((row) => [row.classKey, row]))
  const attachments = new Map(
    catalog.pendingAttachments.map((item) => [item.classKey, item.stages])
  )
  for (const key of attachments.keys()) {
    if (!classes.get(key)?.active) throw new Error(`편입할 직업을 찾을 수 없습니다. ${key}`)
  }

  const changes: Change[] = []
  const updates: WorkbenchUpdate[] = []
  const batch: JobClassChanges = { classes: [], deactivations, affiliations, races, weaponTypes }
  const describe = (
    field: keyof JobDbMetadata,
    value: JobDbMetadata[keyof JobDbMetadata]
  ): string => {
    if (field === 'race')
      return options.races.find(({ key }) => key === value)?.label ?? String(value)
    if (Array.isArray(value)) {
      return value
        .map((key) => (field.endsWith('Weapons') ? (weaponNames.get(key) ?? key) : key))
        .join(', ')
    }
    return String(value)
  }

  const keys = [...new Set([...classes.keys(), ...newClasses.keys()])].sort()
  for (const key of keys) {
    const row = classes.get(key)
    const created = newClasses.get(key)
    if (created && row) throw new Error(`이미 등록된 직업입니다. ${created.displayName}`)
    if (row && !row.active) continue
    const displayName = created?.displayName ?? row!.displayName
    if (deactivated.has(key)) {
      changes.push({ kind: 'deactivation', name: displayName, details: [] })
    }
    const stages = created ? advancementInputs(created.stages) : row!.advancements
    const attached = attachments.get(key) ?? []
    const representative = [...stages, ...attached].find(({ stage }) => stage === 4)?.jobId
    const before: JobDbMetadata = row
      ? databaseJobMetadata(row, database)
      : {
          englishName: '',
          classGroup: created!.classGroup,
          affiliation: created!.affiliation,
          race: created!.race,
          ...defaultJobStats(displayName, created!.classGroup),
          primaryWeapons: [],
          secondaryWeapons: []
        }
    const after = { ...before }
    const changed = new Set<keyof JobDbMetadata>()
    const matching: WorkbenchUpdate[] = []
    for (const workbench of workbenches) {
      for (const record of workbench.records) {
        if (record.reviewStatus !== 'pending' || record.rawIdentity.jobID !== representative)
          continue
        const edited = normalizedMetadata(record, before.race ?? '')
        for (const field of Object.keys(fieldLabels) as (keyof JobDbMetadata)[]) {
          if (isDeepStrictEqual(before[field], edited[field])) continue
          if (changed.has(field) && !isDeepStrictEqual(after[field], edited[field])) {
            throw new Error(
              `여러 편집 작업본의 값이 다릅니다. ${displayName} · ${fieldLabels[field]}`
            )
          }
          Object.assign(after, { [field]: edited[field] })
          changed.add(field)
        }
        matching.push({ options: workbench.options, record, classKey: key })
      }
    }

    if (!created && !attached.length && !changed.size) continue
    if (created) {
      changes.push({
        kind: 'class',
        name: displayName,
        details: [
          ...(['affiliation', 'race', 'classGroup'] as const).map((field) => ({
            field: fieldLabels[field],
            after: describe(field, after[field])
          })),
          {
            field: '전직',
            after: stages.map(({ stage, jobId }) => `${stage}차 ${jobId}`).join(', ')
          }
        ]
      })
    }
    if (attached.length)
      changes.push({
        kind: 'attachment',
        name: displayName,
        details: attached.map(({ jobId, stage }) => ({ field: `${stage}차`, after: jobId }))
      })
    if (changed.size) {
      changes.push({
        kind: 'fields',
        name: displayName,
        details: [...changed].sort().map((field) => ({
          field: fieldLabels[field],
          before: describe(field, before[field]),
          after: describe(field, after[field])
        }))
      })
    }
    const metadata = row && !changed.size ? row : metadataInput(after, options, pendingWeapons)
    batch.classes.push({
      expectedRevision: row?.revision ?? 0,
      jobClass: {
        key,
        source: row?.source ?? 'app',
        displayName,
        englishName: metadata.englishName,
        classGroupKeys: metadata.classGroupKeys,
        affiliationKey: metadata.affiliationKey,
        raceKey: metadata.raceKey,
        mainStats: metadata.mainStats,
        subStats: metadata.subStats,
        weapons:
          row && !changed.has('primaryWeapons') && !changed.has('secondaryWeapons')
            ? row.weapons
            : metadata.weapons,
        advancements: advancementInputs([...stages, ...attached])
      }
    })
    updates.push(...matching)
  }
  const appliedRecords = new Set(updates.map(({ record }) => record))
  for (const { records } of workbenches) {
    const unmatched = records.find(
      (record) =>
        record.reviewStatus === 'pending' &&
        !appliedRecords.has(record) &&
        [...record.after.primaryWeapons, ...record.after.secondaryWeapons].some((key) =>
          pendingWeapons.has(key)
        )
    )
    if (unmatched) {
      throw new Error(
        `새 무기를 연결한 작업본의 대표 직업을 찾을 수 없습니다. jobID ${unmatched.rawIdentity.jobID}`
      )
    }
  }

  for (const { key, label } of affiliations)
    changes.push({ kind: 'affiliation', name: label, details: [{ field: 'key', after: key }] })
  for (const { key, label } of races)
    changes.push({ kind: 'race', name: label, details: [{ field: 'key', after: key }] })
  for (const { key, weaponType } of weaponTypes)
    changes.push({
      kind: 'weapon',
      name: weaponType.part,
      details: [
        { field: 'key', after: key },
        { field: '분류', after: weaponType.category === 'weapon' ? '주무기' : '보조무기' },
        {
          field: '이용 범위',
          after: weaponType.allowedJobIds.length
            ? weaponType.allowedJobIds.join(', ')
            : weaponClassGroups
                .filter(({ key }) => weaponType.classGroupKeys.includes(key))
                .map(({ label }) => label)
                .join(', ')
        },
        ...(weaponType.handType
          ? [
              { field: '손 타입', after: weaponType.handType },
              { field: '무기 상수', after: String(weaponType.weaponConstant) },
              { field: '공격속도', after: weaponType.attackSpeed?.toString() ?? '' }
            ]
          : [])
      ]
    })
  const expectedRevisions = Object.fromEntries([
    ...batch.classes.map(({ jobClass, expectedRevision }) => [jobClass.key, expectedRevision]),
    ...deactivations.map(({ key, expectedRevision }) => [key, expectedRevision])
  ])
  const identities = updates
    .map(({ options, record, classKey }) => [
      options.changeSetId,
      record.recordId,
      record.revision,
      classKey
    ])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  const hash = createHash('sha256')
    .update(
      JSON.stringify({ batch, changes, identities }, (_, value) =>
        typeof value === 'bigint' ? value.toString() : value
      )
    )
    .digest('hex')
  const preview: JobDbPreview = { hash, expectedRevisions, changes }
  return { batch, preview, updates }
}
