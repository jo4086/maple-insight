import { JobClassConfirmationError } from '@maple/db/admin'

import { jobCatalogEntry, type JobCatalog } from '../../../shared/job-catalog'
import {
  describeConfirmationMissing,
  type JobDbApplyResult,
  type JobDbPreview
} from '../../../shared/job-db'

import {
  backupJobCatalog,
  readJobCatalog,
  remapCatalogKeys,
  serializeCatalogOperation,
  updateCatalog
} from './job-catalog'
import { listDatabaseWeaponTypes } from './job-data'
import { buildJobDbPlan } from './job-db-preview'
import { jobClassRepository, type JobClassRepository } from './job-db-repository'
import { moveJobEditorDraft } from './job-editor-drafts'

type Options = {
  dataRoot: string
  repository?: JobClassRepository
}

async function makePlan(options: Options, catalog: JobCatalog) {
  const repository = options.repository ?? jobClassRepository
  const [database, globalWeapons] = await Promise.all([
    repository.read(),
    options.repository ? [] : listDatabaseWeaponTypes().catch(() => [])
  ])
  const names = new Map([
    ...globalWeapons.map(({ key, part }) => [key, part] as const),
    ...catalog.pendingWeaponTypes.map(({ key, part }) => [`pending:${key}`, part] as const)
  ])
  return { ...buildJobDbPlan(database, catalog, names), repository }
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
      const { batch, preview, repository } = await makePlan(options, catalog)
      if (preview.changes.some(({ kind }) => kind === 'conflict'))
        throw new Error('편집을 시작한 뒤 DB revision이 바뀌었습니다. 충돌을 해결해 주세요.')
      const invalid = preview.changes.filter(({ kind }) => kind === 'confirmation-error')
      if (invalid.length)
        throw new Error(
          invalid
            .map(
              ({ name, details }) => `${name} 확정에 필요한 정보가 빠졌습니다. ${details[0].after}`
            )
            .join('\n')
        )
      if (hash !== preview.hash)
        throw new Error('DB 반영 대기 내용이 바뀌었습니다. 미리보기를 다시 열어 주세요.')
      if (!preview.changes.length) return catalog

      const applied = await repository.apply(batch)
      committed = true
      await backupJobCatalog(options.dataRoot, catalog)
      const appliedKeys = new Set(batch.classes.map(({ jobClass }) => jobClass.key))
      count = preview.changes.length
      for (const [from, to] of Object.entries(catalog.pendingKeyChanges))
        await moveJobEditorDraft(options.dataRoot, from, to)
      const revisions = new Map(applied.map(({ key, revision }) => [key, revision]))
      return remapCatalogKeys(
        {
          ...catalog,
          pendingConfirmations: {},
          pendingKeyChanges: {},
          promotedClasses: [],
          pendingAttachments: [],
          pendingDeactivations: [],
          customAffiliations: [],
          customRaces: [],
          pendingWeaponTypes: [],
          pendingEdits: Object.fromEntries(
            Object.entries(catalog.pendingEdits).flatMap(([key, edit]) => {
              const appliedKey = jobCatalogEntry(catalog.pendingKeyChanges, key) ?? key
              if (appliedKeys.has(appliedKey)) return []
              return [
                [
                  key,
                  { ...edit, expectedRevision: revisions.get(appliedKey) ?? edit.expectedRevision }
                ]
              ]
            })
          )
        },
        catalog.pendingKeyChanges
      )
    })
  } catch (error) {
    if (committed) {
      throw new Error(
        `DB에 반영했지만 로컬 반영 기록을 저장하지 못했습니다. ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      )
    }
    if (error instanceof JobClassConfirmationError)
      throw new Error(
        `${error.key} 확정에 필요한 정보가 빠졌습니다. ${describeConfirmationMissing(error.missing)}`,
        { cause: error }
      )
    throw error
  }
  return { count }
}
