import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  compareJobIds,
  isCatalogJobId,
  validateAttachment,
  validatePromotion,
  type AttachJobsRequest,
  type PromotedClass,
  type PromoteJobsRequest,
  type JobCatalog,
  type PendingJobEdit,
  type SetJobsHiddenRequest
} from '../../../shared/job-catalog'
import {
  migrateClassGroups,
  parseJobStats,
  type JobMetadataFields,
  type WeaponTypeOption
} from '../../../shared/job-data'
import {
  isStoredTaxonomyKey,
  taxonomyOptions,
  validateTaxonomyOption,
  type CustomTaxonomyOption,
  type TaxonomyOption,
  type TaxonomyField
} from '../../../shared/job-taxonomy-options'
import { validatePendingWeaponType, type PendingWeaponType } from '../../../shared/job-weapons'

import type { JobClassDatabase } from './job-db-repository'

type ReadDatabase = () => Promise<JobClassDatabase | null>

function owners(database: JobClassDatabase | null, catalog: JobCatalog) {
  return (database?.classes ?? []).map((row) => ({
    classKey: row.key,
    source: row.source,
    active: row.active && !catalog.pendingDeactivations.includes(row.key),
    stages: [
      ...row.advancements,
      ...catalog.pendingAttachments
        .filter(({ classKey }) => classKey === row.key)
        .flatMap(({ stages }) => stages)
    ]
  }))
}

const catalogDirectory = (dataRoot: string): string => join(dataRoot, '.job-catalog')

function sortJobIds(ids: Iterable<string>): string[] {
  return [...ids].sort(compareJobIds)
}

const classKeyPattern = /^app-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isTimestamp(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  )
}

function readOptions(value: unknown): CustomTaxonomyOption[] {
  if (!Array.isArray(value)) throw new Error('Invalid job catalog: expected taxonomy options')
  const existing: TaxonomyOption[] = []
  const options: CustomTaxonomyOption[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      throw new Error('Invalid job catalog: invalid taxonomy option')
    const { createdAt, ...option } = item
    if (
      !isTimestamp(createdAt) ||
      typeof option.label !== 'string' ||
      option.label !== option.label.trim() ||
      validateTaxonomyOption(option, existing, isStoredTaxonomyKey).length
    )
      throw new Error('Invalid job catalog: invalid taxonomy option')
    options.push(item)
    existing.push(item)
  }
  return options
}

function readPendingWeaponTypes(value: unknown): PendingWeaponType[] {
  if (!Array.isArray(value)) throw new Error('Invalid job catalog: expected pending weapon types')
  const weapons: PendingWeaponType[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !isTimestamp(item.createdAt))
      throw new Error('Invalid job catalog: invalid pending weapon type')
    const { createdAt, ...input } = item
    try {
      weapons.push({ ...validatePendingWeaponType(input, weapons), createdAt })
    } catch (cause) {
      throw new Error('Invalid job catalog: invalid pending weapon type', { cause })
    }
  }
  return weapons
}

function validatePromotedClasses(classes: PromotedClass[]): void {
  const previous: PromotedClass[] = []
  const keys = new Set<string>()
  for (const item of classes) {
    if (
      validatePromotion({ ...item, race: '' }, previous).length ||
      typeof item.classKey !== 'string' ||
      !classKeyPattern.test(item.classKey) ||
      keys.has(item.classKey) ||
      !isTimestamp(item.createdAt) ||
      (item.race !== '' && !isStoredTaxonomyKey(item.race))
    ) {
      throw new Error('Invalid job catalog: invalid promoted class')
    }
    previous.push(item)
    keys.add(item.classKey)
  }
}

export async function readJobCatalog(dataRoot: string): Promise<JobCatalog> {
  const filename = join(catalogDirectory(dataRoot), 'catalog.json')
  const contents = await readFile(filename, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (contents === null)
    return {
      schemaVersion: 5,
      pendingEdits: {},
      migratedJobRecords: [],
      pendingAttachments: [],
      pendingDeactivations: [],
      hiddenJobIds: [],
      promotedClasses: [],
      customAffiliations: [],
      customRaces: [],
      pendingWeaponTypes: []
    }

  let value: (Partial<Omit<JobCatalog, 'schemaVersion'>> & { schemaVersion?: number }) | null
  try {
    value = JSON.parse(contents)
  } catch (cause) {
    throw new Error('Invalid job catalog: catalog.json contains malformed JSON', { cause })
  }
  const legacy = value?.schemaVersion === 1
  const latest = value?.schemaVersion === 5
  const current = latest || value?.schemaVersion === 4
  const hasWeapons = current || value?.schemaVersion === 3
  if (
    !value ||
    (!legacy && !hasWeapons && value.schemaVersion !== 2) ||
    Object.keys(value).length !== (legacy ? 3 : latest ? 10 : current ? 8 : hasWeapons ? 6 : 5) ||
    !Array.isArray(value.hiddenJobIds) ||
    !value.hiddenJobIds.every(isCatalogJobId) ||
    !Array.isArray(value.promotedClasses)
  ) {
    throw new Error(
      'Invalid job catalog: expected schema version 1 through 5 and valid catalog arrays'
    )
  }
  const promotedClasses = value.promotedClasses.map((item) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid job catalog: invalid promoted class')
    return {
      ...item,
      classGroup: current ? item.classGroup : migrateClassGroups(item.classGroup),
      race: legacy ? '' : item.race
    }
  })
  validatePromotedClasses(promotedClasses)
  for (const item of promotedClasses) {
    if (item.pendingFields !== undefined) readPendingFields(item.pendingFields)
  }
  const pendingAttachments = current ? value.pendingAttachments : []
  const pendingDeactivations = current ? value.pendingDeactivations : []
  if (
    !Array.isArray(pendingAttachments) ||
    !Array.isArray(pendingDeactivations) ||
    pendingDeactivations.some((key) => typeof key !== 'string' || !classKeyPattern.test(key)) ||
    new Set(pendingDeactivations).size !== pendingDeactivations.length ||
    pendingAttachments.some(
      (item) =>
        !item ||
        typeof item.classKey !== 'string' ||
        validateAttachment(item, [{ classKey: item.classKey, stages: [] }]).length
    ) ||
    new Set(pendingAttachments.map(({ classKey }) => classKey)).size !== pendingAttachments.length
  )
    throw new Error('Invalid job catalog: invalid pending class changes')

  const migratedJobRecords = latest ? value.migratedJobRecords : []
  if (
    !Array.isArray(migratedJobRecords) ||
    migratedJobRecords.some(
      (record) =>
        !record ||
        typeof record.id !== 'string' ||
        (record.skippedClassName !== undefined && typeof record.skippedClassName !== 'string')
    )
  )
    throw new Error('Invalid migrated job records')
  return {
    schemaVersion: 5,
    migratedJobRecords,
    pendingEdits: latest ? readPendingEdits(value.pendingEdits) : {},
    hiddenJobIds: sortJobIds(new Set(value.hiddenJobIds)),
    promotedClasses,
    pendingAttachments,
    pendingDeactivations,
    customAffiliations: legacy ? [] : readOptions(value.customAffiliations),
    customRaces: legacy ? [] : readOptions(value.customRaces),
    pendingWeaponTypes: hasWeapons ? readPendingWeaponTypes(value.pendingWeaponTypes) : []
  }
}

async function writeJobCatalog(dataRoot: string, catalog: JobCatalog): Promise<void> {
  const directory = catalogDirectory(dataRoot)
  await mkdir(directory, { recursive: true })
  const temp = join(directory, `catalog-${randomUUID()}.tmp`)
  const file = await open(temp, 'wx')
  try {
    try {
      await file.writeFile(JSON.stringify(catalog, null, 2) + '\n')
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temp, join(directory, 'catalog.json'))
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

let writeQueue: Promise<unknown> = Promise.resolve()

export function serializeCatalogOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation)
  writeQueue = result.catch(() => {})
  return result
}

export function updateCatalog(
  dataRoot: string,
  change: (catalog: JobCatalog) => JobCatalog | Promise<JobCatalog>
): Promise<JobCatalog> {
  return serializeCatalogOperation(async () => {
    const catalog = await readJobCatalog(dataRoot)
    const next = await change(catalog)
    if (next !== catalog) await writeJobCatalog(dataRoot, next)
    return next
  })
}

export async function backupJobCatalog(dataRoot: string, catalog: JobCatalog): Promise<void> {
  const directory = join(catalogDirectory(dataRoot), 'backups')
  await mkdir(directory, { recursive: true })
  const timestamp = new Date().toISOString().replaceAll(':', '-')
  const original = await readFile(join(catalogDirectory(dataRoot), 'catalog.json')).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
      return JSON.stringify(catalog, null, 2) + '\n'
    }
  )
  await writeFile(join(directory, `${timestamp}.json`), original, { flag: 'wx' })
}

export function setJobsHidden(
  dataRoot: string,
  request: SetJobsHiddenRequest
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const ids = new Set(catalog.hiddenJobIds)
    for (const id of request.jobIds) {
      if (request.hidden) ids.add(id)
      else ids.delete(id)
    }
    if (ids.size === catalog.hiddenJobIds.length) return catalog
    return { ...catalog, hiddenJobIds: sortJobIds(ids) }
  })
}

export function promoteJobs(
  dataRoot: string,
  request: PromoteJobsRequest,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, async (catalog) => {
    const database = (await readDatabase?.()) ?? null
    const jobOwners = owners(database, catalog)
    if (
      request.stages.some(({ jobId }) =>
        jobOwners.some(({ stages }) => stages.some((stage) => stage.jobId === jobId))
      )
    )
      throw new Error('already-classified')
    const errors = validatePromotion(request, catalog.promotedClasses)
    if (errors.length) throw new Error(errors.join(', '))

    const { displayName, affiliation, race = '', classGroup, stages } = request
    if (race && !taxonomyOptions('race', catalog, database?.races).some(({ key }) => key === race))
      throw new Error('Unknown race key')
    const promoted: PromotedClass = {
      classKey: `app-${randomUUID()}`,
      displayName: displayName.trim(),
      affiliation,
      race,
      classGroup,
      stages: stages.map(({ jobId, stage }) => ({ jobId, stage })),
      createdAt: new Date().toISOString()
    }
    const promotedIds = new Set(stages.map(({ jobId }) => jobId))
    return {
      ...catalog,
      hiddenJobIds: catalog.hiddenJobIds.filter((id) => !promotedIds.has(id)),
      promotedClasses: [...catalog.promotedClasses, promoted]
    }
  })
}

export function attachJobs(
  dataRoot: string,
  request: AttachJobsRequest,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, async (catalog) => {
    const jobOwners = owners((await readDatabase?.()) ?? null, catalog)
    const target = jobOwners.find(
      ({ classKey, active }) => classKey === request?.classKey && active
    )
    const allOwners = [...catalog.promotedClasses, ...jobOwners]
    const errors = validateAttachment(
      request,
      [...catalog.promotedClasses, ...jobOwners.filter(({ active }) => active)],
      target?.source === 'taxonomy'
        ? [...catalog.promotedClasses, ...jobOwners.filter(({ source }) => source === 'app')]
        : allOwners
    )
    if (errors.length) throw new Error(errors.join(', '))

    const stages = request.stages.map(({ jobId, stage }) => ({ jobId, stage }))
    const attachedIds = new Set(stages.map(({ jobId }) => jobId))
    return {
      ...catalog,
      hiddenJobIds: catalog.hiddenJobIds.filter((id) => !attachedIds.has(id)),
      pendingAttachments: target
        ? [
            ...catalog.pendingAttachments.filter(({ classKey }) => classKey !== target.classKey),
            {
              classKey: target.classKey,
              stages: [
                ...(catalog.pendingAttachments.find(({ classKey }) => classKey === target.classKey)
                  ?.stages ?? []),
                ...stages
              ]
            }
          ]
        : catalog.pendingAttachments,
      promotedClasses: catalog.promotedClasses.map((item) =>
        item.classKey === request.classKey
          ? { ...item, stages: [...item.stages, ...stages].sort((a, b) => a.stage - b.stage) }
          : item
      )
    }
  })
}

export function addPendingWeaponType(
  dataRoot: string,
  request: unknown,
  databaseWeapons: readonly WeaponTypeOption[]
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const weapon = validatePendingWeaponType(request, [
      ...databaseWeapons,
      ...catalog.pendingWeaponTypes
    ])
    return {
      ...catalog,
      pendingWeaponTypes: [
        ...catalog.pendingWeaponTypes,
        { ...weapon, createdAt: new Date().toISOString() }
      ]
    }
  })
}

export function demoteClass(
  dataRoot: string,
  classKey: string,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, async (catalog) => {
    const promotedClasses = catalog.promotedClasses.filter((item) => item.classKey !== classKey)
    if (promotedClasses.length !== catalog.promotedClasses.length)
      return { ...catalog, promotedClasses }
    const target = owners((await readDatabase?.()) ?? null, catalog).find(
      (row) => row.classKey === classKey
    )
    if (!target?.active || target.source !== 'app') throw new Error('unknown-class-key')
    return {
      ...catalog,
      pendingDeactivations: [...new Set([...catalog.pendingDeactivations, classKey])]
    }
  })
}

function addTaxonomyOption(
  dataRoot: string,
  field: TaxonomyField,
  request: unknown,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, async (catalog) => {
    const database = await readDatabase?.()
    const errors = validateTaxonomyOption(
      request,
      taxonomyOptions(field, catalog, field === 'race' ? database?.races : database?.affiliations)
    )
    if (errors.length) throw new Error(errors.join(' '))
    const { key, label } = request as Pick<CustomTaxonomyOption, 'key' | 'label'>
    const fieldName = field === 'race' ? 'customRaces' : 'customAffiliations'
    const option = { key, label: label.trim(), createdAt: new Date().toISOString() }
    return { ...catalog, [fieldName]: [...catalog[fieldName], option] }
  })
}

export function addAffiliation(
  dataRoot: string,
  request: unknown,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return addTaxonomyOption(dataRoot, 'affiliation', request, readDatabase)
}

export function addRace(
  dataRoot: string,
  request: unknown,
  readDatabase?: ReadDatabase
): Promise<JobCatalog> {
  return addTaxonomyOption(dataRoot, 'race', request, readDatabase)
}

export const isJobClassKey = (key: unknown): key is string =>
  typeof key === 'string' &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) &&
  !Object.hasOwn(Object.prototype, key)

export function readPendingFields(value: unknown): Partial<JobMetadataFields> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid pending job fields')
  for (const [key, field] of Object.entries(value)) {
    switch (key) {
      case 'classGroup':
      case 'primaryWeapons':
      case 'secondaryWeapons':
        if (
          Array.isArray(field) &&
          field.every((item) => typeof item === 'string') &&
          new Set(field).size === field.length
        )
          continue
        break
      case 'englishName':
      case 'affiliation':
        if (typeof field === 'string' && field.length <= 100) continue
        break
      case 'race':
        if (field === '' || isStoredTaxonomyKey(field)) continue
        break
      case 'mainStat':
      case 'subStat':
        if (typeof field === 'string' && parseJobStats(field)) continue
    }
    throw new Error(`Invalid pending job field: ${key}`)
  }
  return value as Partial<JobMetadataFields>
}

function readPendingEdits(value: unknown): JobCatalog['pendingEdits'] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid pending job edits')
  const entries = Object.entries(value).map(([key, edit]) => {
    if (
      !isJobClassKey(key) ||
      !edit ||
      typeof edit !== 'object' ||
      Object.keys(edit).length !== 2 ||
      !Number.isSafeInteger(edit.expectedRevision) ||
      edit.expectedRevision < 1
    )
      throw new Error('Invalid pending job edit')
    const fields = readPendingFields(edit.fields)
    if (!Object.keys(fields).length) throw new Error('Empty pending job edit')
    return [key, { expectedRevision: edit.expectedRevision, fields }]
  })
  return Object.fromEntries(entries)
}

function withoutPendingEdit(edits: JobCatalog['pendingEdits'], classKey: string) {
  const next = { ...edits }
  delete next[classKey]
  return next
}

export function setPendingJobEdit(
  catalog: JobCatalog,
  classKey: string,
  edit?: PendingJobEdit
): JobCatalog {
  const promoted = catalog.promotedClasses.find((item) => item.classKey === classKey)
  if (promoted) {
    if (edit && edit.expectedRevision !== 0) throw new Error('Stale job DB revision')
    const { pendingFields: _pendingFields, ...base } = promoted
    if (!edit && !promoted.pendingFields) return catalog
    return {
      ...catalog,
      promotedClasses: catalog.promotedClasses.map((item) =>
        item === promoted ? { ...base, ...(edit ? { pendingFields: edit.fields } : {}) } : item
      )
    }
  }
  if (!edit && !Object.hasOwn(catalog.pendingEdits, classKey)) return catalog
  return {
    ...catalog,
    pendingEdits: edit
      ? { ...catalog.pendingEdits, [classKey]: edit }
      : withoutPendingEdit(catalog.pendingEdits, classKey)
  }
}

export function clearPendingJobEdit(dataRoot: string, classKey: string) {
  if (!isJobClassKey(classKey)) throw new Error('Invalid job class key')
  return updateCatalog(dataRoot, (catalog) => setPendingJobEdit(catalog, classKey))
}
