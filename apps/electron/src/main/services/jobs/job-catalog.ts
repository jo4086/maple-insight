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
  type SetJobsHiddenRequest
} from '../../../shared/job-catalog'
import { migrateClassGroups, type WeaponTypeOption } from '../../../shared/job-data'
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
      schemaVersion: 4,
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
  const current = value?.schemaVersion === 4
  const hasWeapons = current || value?.schemaVersion === 3
  if (
    !value ||
    (!legacy && !hasWeapons && value.schemaVersion !== 2) ||
    Object.keys(value).length !== (legacy ? 3 : current ? 8 : hasWeapons ? 6 : 5) ||
    !Array.isArray(value.hiddenJobIds) ||
    !value.hiddenJobIds.every(isCatalogJobId) ||
    !Array.isArray(value.promotedClasses)
  ) {
    throw new Error(
      'Invalid job catalog: expected schema version 1, 2, 3 or 4 and valid catalog arrays'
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

  return {
    schemaVersion: 4,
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
      pendingDeactivations: [...catalog.pendingDeactivations, classKey]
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
