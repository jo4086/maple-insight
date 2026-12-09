import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'

import {
  compareJobIds,
  isCatalogJobId,
  validatePromotion,
  type PromotedClass,
  type PromoteJobsRequest,
  type JobCatalog,
  type SetJobsHiddenRequest
} from '../../../shared/job-catalog'

const catalogDirectory = (dataRoot: string): string => join(dataRoot, '.job-catalog')

function sortJobIds(ids: Iterable<string>): string[] {
  return [...ids].sort(compareJobIds)
}

const classKeyPattern = /^app-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function validatePromotedClasses(classes: PromotedClass[]): void {
  const previous: PromotedClass[] = []
  const keys = new Set<string>()
  for (const item of classes) {
    if (
      validatePromotion(item, previous).length ||
      typeof item.classKey !== 'string' ||
      !classKeyPattern.test(item.classKey) ||
      keys.has(item.classKey) ||
      typeof item.createdAt !== 'string' ||
      !Number.isFinite(Date.parse(item.createdAt)) ||
      new Date(item.createdAt).toISOString() !== item.createdAt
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
  if (contents === null) return { schemaVersion: 1, hiddenJobIds: [], promotedClasses: [] }

  let value: Partial<JobCatalog> | null
  try {
    value = JSON.parse(contents)
  } catch (cause) {
    throw new Error('Invalid job catalog: catalog.json contains malformed JSON', { cause })
  }
  if (
    value?.schemaVersion !== 1 ||
    Object.keys(value).length !== 3 ||
    !Array.isArray(value.hiddenJobIds) ||
    !value.hiddenJobIds.every(isCatalogJobId) ||
    !Array.isArray(value.promotedClasses)
  ) {
    throw new Error('Invalid job catalog: expected schema version 1 and valid catalog arrays')
  }
  validatePromotedClasses(value.promotedClasses)
  return {
    schemaVersion: 1,
    hiddenJobIds: sortJobIds(new Set(value.hiddenJobIds)),
    promotedClasses: value.promotedClasses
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

    const { displayName, affiliation, classGroup, stages } = request
    const promoted: PromotedClass = {
      classKey: `app-${randomUUID()}`,
      displayName: displayName.trim(),
      affiliation,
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

export function demoteClass(dataRoot: string, classKey: string): Promise<JobCatalog> {
  return updateCatalog(dataRoot, (catalog) => {
    const promotedClasses = catalog.promotedClasses.filter((item) => item.classKey !== classKey)
    if (promotedClasses.length === catalog.promotedClasses.length)
      throw new Error('unknown-class-key')
    return { ...catalog, promotedClasses }
  })
}
