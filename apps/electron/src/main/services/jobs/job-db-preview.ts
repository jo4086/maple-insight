import { createHash } from 'node:crypto'

import type { JobClassChanges } from '@maple/db/admin'

import type { JobCatalog } from '../../../shared/job-catalog'
import type { JobDbPreview } from '../../../shared/job-db'
import { weaponClassGroups } from '../../../shared/job-weapons'

import { databaseJobMetadata } from './database-job-groups'
import {
  advancementInputs,
  catalogAdds,
  metadataInput,
  changedJobFields,
  promotedJobMetadata,
  weaponTypeInput,
  type JobDbMetadata
} from './job-db-fields'
import type { JobClassDatabase } from './job-db-repository'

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
  const conflicts: Record<string, number> = {}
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

  const keys = [
    ...new Set([...classes.keys(), ...newClasses.keys(), ...Object.keys(catalog.pendingEdits)])
  ].sort()
  for (const key of keys) {
    const row = classes.get(key)
    const created = newClasses.get(key)
    const edit = catalog.pendingEdits[key]
    const displayName = created?.displayName ?? row?.displayName ?? key
    const expected = created ? 0 : edit?.expectedRevision
    if ((created && row) || (edit && (!row?.active || row.revision !== expected))) {
      conflicts[key] = expected!
      changes.push({
        kind: 'conflict',
        name: displayName,
        details: [
          {
            field: 'DB revision',
            before: String(expected),
            after: row?.active ? String(row.revision) : '직업을 찾을 수 없습니다'
          }
        ]
      })
      continue
    }
    if (row && !row.active) continue
    if (deactivated.has(key)) {
      changes.push({ kind: 'deactivation', name: displayName, details: [] })
    }
    const stages = created ? advancementInputs(created.stages) : row!.advancements
    const attached = attachments.get(key) ?? []
    const before = created ? promotedJobMetadata(created) : databaseJobMetadata(row!, database)
    const after = { ...before, ...(created?.pendingFields ?? edit?.fields) }
    const changed = Object.keys(changedJobFields(before, after)) as (keyof JobDbMetadata)[]
    if (!created && !attached.length && !changed.length) continue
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
    if (changed.length) {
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
    const metadata = row && !changed.length ? row : metadataInput(after, options, pendingWeapons)
    batch.classes.push({
      expectedRevision: expected ?? row?.revision ?? 0,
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
          row && !changed.includes('primaryWeapons') && !changed.includes('secondaryWeapons')
            ? row.weapons
            : metadata.weapons,
        advancements: advancementInputs([...stages, ...attached])
      }
    })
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
    ...deactivations.map(({ key, expectedRevision }) => [key, expectedRevision]),
    ...Object.entries(conflicts)
  ])
  const hash = createHash('sha256')
    .update(
      JSON.stringify({ batch, changes, pendingEdits: catalog.pendingEdits }, (_, value) =>
        typeof value === 'bigint' ? value.toString() : value
      )
    )
    .digest('hex')
  const preview: JobDbPreview = { hash, expectedRevisions, changes }
  return { batch, preview }
}
