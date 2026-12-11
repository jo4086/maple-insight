import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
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
import type { WeaponTypeOption } from '../../../shared/job-data'
import {
  taxonomyOptions,
  validateTaxonomyOption,
  type CustomTaxonomyOption,
  type TaxonomyField
} from '../../../shared/job-taxonomy-options'
import { validatePendingWeaponType, type PendingWeaponType } from '../../../shared/job-weapons'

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

function readOptions(value: unknown, field: TaxonomyField): CustomTaxonomyOption[] {
  if (!Array.isArray(value)) throw new Error('Invalid job catalog: expected taxonomy options')
  const existing = taxonomyOptions(field)
  const options: CustomTaxonomyOption[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      throw new Error('Invalid job catalog: invalid taxonomy option')
    const { createdAt, ...option } = item
    if (
      !isTimestamp(createdAt) ||
      typeof option.label !== 'string' ||
      option.label !== option.label.trim() ||
      validateTaxonomyOption(option, existing).length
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
      validatePromotion(item, previous).length ||
      typeof item.classKey !== 'string' ||
      !classKeyPattern.test(item.classKey) ||
      keys.has(item.classKey) ||
      !isTimestamp(item.createdAt)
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
      schemaVersion: 3,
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
  const current = value?.schemaVersion === 3
  if (
    !value ||
    (!legacy && !current && value.schemaVersion !== 2) ||
    Object.keys(value).length !== (legacy ? 3 : current ? 6 : 5) ||
    !Array.isArray(value.hiddenJobIds) ||
    !value.hiddenJobIds.every(isCatalogJobId) ||
    !Array.isArray(value.promotedClasses)
  ) {
    throw new Error(
      'Invalid job catalog: expected schema version 1, 2 or 3 and valid catalog arrays'
    )
  }
  validatePromotedClasses(value.promotedClasses)
  const catalog: JobCatalog = {
    schemaVersion: 3,
    hiddenJobIds: sortJobIds(new Set(value.hiddenJobIds)),
    promotedClasses: legacy
      ? value.promotedClasses.map((item) => ({ ...item, race: '' }))
      : value.promotedClasses,
    customAffiliations: legacy ? [] : readOptions(value.customAffiliations, 'affiliation'),
    customRaces: legacy ? [] : readOptions(value.customRaces, 'race'),
    pendingWeaponTypes: current ? readPendingWeaponTypes(value.pendingWeaponTypes) : []
  }
  const races = taxonomyOptions('race', catalog)
  if (
    catalog.promotedClasses.some(
      ({ race }) => race !== '' && !races.some(({ key }) => key === race)
    )
  )
    throw new Error('Invalid job catalog: invalid promoted race')
  return catalog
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

function updateCatalog(
  dataRoot: string,
  change: (catalog: JobCatalog) => JobCatalog
): Promise<JobCatalog> {
  const update = writeQueue.then(async () => {
    const catalog = await readJobCatalog(dataRoot)
    const next = change(catalog)
    if (next !== catalog) await writeJobCatalog(dataRoot, next)
    return next
  })
  writeQueue = update.catch(() => {})
  return update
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

export function promoteJobs(dataRoot: string, request: PromoteJobsRequest): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const errors = validatePromotion(request, catalog.promotedClasses)
    if (errors.length) throw new Error(errors.join(', '))

    const { displayName, affiliation, race = '', classGroup, stages } = request
    if (race && !taxonomyOptions('race', catalog).some(({ key }) => key === race))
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

export function attachJobs(dataRoot: string, request: AttachJobsRequest): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const errors = validateAttachment(request, catalog.promotedClasses)
    if (errors.length) throw new Error(errors.join(', '))

    const stages = request.stages.map(({ jobId, stage }) => ({ jobId, stage }))
    const attachedIds = new Set(stages.map(({ jobId }) => jobId))
    return {
      ...catalog,
      hiddenJobIds: catalog.hiddenJobIds.filter((id) => !attachedIds.has(id)),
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

export function demoteClass(dataRoot: string, classKey: string): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const promotedClasses = catalog.promotedClasses.filter((item) => item.classKey !== classKey)
    if (promotedClasses.length === catalog.promotedClasses.length)
      throw new Error('unknown-class-key')
    return { ...catalog, promotedClasses }
  })
}

function addTaxonomyOption(
  dataRoot: string,
  field: TaxonomyField,
  request: unknown
): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const errors = validateTaxonomyOption(request, taxonomyOptions(field, catalog))
    if (errors.length) throw new Error(errors.join(' '))
    const { key, label } = request as Pick<CustomTaxonomyOption, 'key' | 'label'>
    const fieldName = field === 'race' ? 'customRaces' : 'customAffiliations'
    const option = { key, label: label.trim(), createdAt: new Date().toISOString() }
    return { ...catalog, [fieldName]: [...catalog[fieldName], option] }
  })
}

export function addAffiliation(dataRoot: string, request: unknown): Promise<JobCatalog> {
  return addTaxonomyOption(dataRoot, 'affiliation', request)
}

export function addRace(dataRoot: string, request: unknown): Promise<JobCatalog> {
  return addTaxonomyOption(dataRoot, 'race', request)
}
