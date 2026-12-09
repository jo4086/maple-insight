import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'

import {
  compareJobIds,
  isCatalogJobId,
  type JobCatalog,
  type SetJobsHiddenRequest
} from '../../../shared/job-catalog'

const catalogDirectory = (dataRoot: string): string => join(dataRoot, '.job-catalog')

function sortJobIds(ids: Iterable<string>): string[] {
  return [...ids].sort(compareJobIds)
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

export function setJobsHidden(
  dataRoot: string,
  request: SetJobsHiddenRequest
): Promise<JobCatalog> {
  const update = writeQueue.then(async () => {
    const catalog = await readJobCatalog(dataRoot)
    const ids = new Set(catalog.hiddenJobIds)
    for (const id of request.jobIds) {
      if (request.hidden) ids.add(id)
      else ids.delete(id)
    }
    if (ids.size === catalog.hiddenJobIds.length) return catalog
    const next = { ...catalog, hiddenJobIds: sortJobIds(ids) }
    await writeJobCatalog(dataRoot, next)
    return next
  })
  writeQueue = update.catch(() => {})
  return update
}
