import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import type { JobCatalog } from '../../../shared/job-catalog'
import type { JobDbApplyResult, JobDbPreview } from '../../../shared/job-db'
import { readCurrentJobMetadata, saveJobMetadataRecord } from '../workbench/edit-workbench'

import { databaseJobMetadata } from './database-job-groups'
import {
  backupJobCatalog,
  readJobCatalog,
  serializeCatalogOperation,
  updateCatalog
} from './job-catalog'
import { listDatabaseWeaponTypes, workbenchOptions } from './job-data'
import { buildJobDbPlan, type WorkbenchJobRecords } from './job-db-preview'
import { jobClassRepository, type JobClassRepository } from './job-db-repository'

type Options = {
  dataRoot: string
  repository?: JobClassRepository
  readWorkbenches?: (dataRoot: string) => Promise<WorkbenchJobRecords[]>
  saveRecord?: typeof saveJobMetadataRecord
}

async function readWorkbenches(dataRoot: string): Promise<WorkbenchJobRecords[]> {
  const results: WorkbenchJobRecords[] = []
  for (const environment of ['test', 'production', 'copy'] as const) {
    const entries = await readdir(join(dataRoot, '.edit-workbenches', environment), {
      withFileTypes: true
    }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
      return []
    })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || !/^\d+\.\d+\.\d+$/.test(entry.name)) continue
      const options = workbenchOptions({ dataRoot, environment, version: entry.name })
      const workbench = await readCurrentJobMetadata(options).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT' || error.message === 'Validation workspace is not ready')
            return null
          throw error
        }
      )
      if (workbench)
        results.push({
          options: { ...options, changeSetId: workbench.changeSetId },
          records: workbench.records
        })
    }
  }
  return results
}

async function makePlan(options: Options, catalog: JobCatalog) {
  const repository = options.repository ?? jobClassRepository
  const [database, workbenches, globalWeapons] = await Promise.all([
    repository.read(),
    (options.readWorkbenches ?? readWorkbenches)(options.dataRoot),
    options.repository ? [] : listDatabaseWeaponTypes().catch(() => [])
  ])
  const names = new Map([
    ...globalWeapons.map(({ key, part }) => [key, part] as const),
    ...catalog.pendingWeaponTypes.map(({ key, part }) => [`pending:${key}`, part] as const)
  ])
  return { ...buildJobDbPlan(database, catalog, workbenches, names), database, repository }
}

export function previewJobDb(options: Options): Promise<JobDbPreview> {
  return serializeCatalogOperation(async () => {
    const catalog = await readJobCatalog(options.dataRoot)
    return (await makePlan(options, catalog)).preview
  })
}

export async function applyJobDb(options: Options, hash: string): Promise<JobDbApplyResult> {
  let count = 0
  let committed = false
  try {
    await updateCatalog(options.dataRoot, async (catalog) => {
      const { batch, preview, updates, database, repository } = await makePlan(options, catalog)
      if (hash !== preview.hash)
        throw new Error('DB 반영 대기 내용이 바뀌었습니다. 미리보기를 다시 열어 주세요.')
      if (!preview.changes.length) return catalog

      const rows = await repository.apply(batch)
      committed = true
      await backupJobCatalog(options.dataRoot, catalog)
      const appliedByKey = new Map(rows.map((row) => [row.key, row]))
      for (const { options: target, record, classKey } of updates) {
        const row = appliedByKey.get(classKey)
        if (!row) throw new Error(`반영된 직업 정보를 찾을 수 없습니다. ${classKey}`)
        await (options.saveRecord ?? saveJobMetadataRecord)({
          ...target,
          jobID: record.rawIdentity.jobID,
          expectedRevision: record.revision,
          after: databaseJobMetadata(row, {
            ...database,
            affiliations: [...database.affiliations, ...(batch.affiliations ?? [])],
            races: [...database.races, ...(batch.races ?? [])]
          }),
          applied: true
        })
      }
      count = preview.changes.length
      return {
        ...catalog,
        promotedClasses: [],
        pendingAttachments: [],
        pendingDeactivations: [],
        customAffiliations: [],
        customRaces: [],
        pendingWeaponTypes: []
      }
    })
  } catch (error) {
    if (committed) {
      throw new Error(
        `DB에 반영했지만 로컬 반영 기록을 저장하지 못했습니다. ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      )
    }
    throw error
  }
  return { count }
}
