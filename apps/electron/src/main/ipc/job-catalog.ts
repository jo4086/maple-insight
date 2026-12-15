import {
  isCatalogJobId,
  validatePromotion,
  type AttachJobsRequest,
  type PromoteJobsRequest,
  type SetJobsHiddenRequest
} from '../../shared/job-catalog'
import type { SaveJobDraftRequest } from '../../shared/job-data'
import {
  acknowledgeJobChange,
  addAffiliation,
  addRace,
  addPendingWeaponType,
  attachJobs,
  demoteClass,
  clearPendingJobEdit,
  isJobClassKey,
  promoteJobs,
  queueJobClassKeyChange,
  setJobConfirmation,
  readJobCatalog,
  setJobsHidden
} from '../services/jobs/job-catalog'
import {
  listDatabaseWeaponTypes,
  listTaxonomyJobGroups,
  savePendingJobEdit,
  readJobClassDatabase
} from '../services/jobs/job-data'
import { groupedJobIds } from '../services/jobs/promoted-job-groups'

import { isVersion } from './job-data'
import type { MainIpcContext } from './register'

const ADD_AFFILIATION_CHANNEL = 'job-catalog:add-affiliation'
const ADD_RACE_CHANNEL = 'job-catalog:add-race'
const ATTACH_CHANNEL = 'job-catalog:attach'
const ADD_WEAPON_CHANNEL = 'job-catalog:add-pending-weapon-type'
const SAVE_EDIT_CHANNEL = 'job-catalog:save-edit'
const CLEAR_EDIT_CHANNEL = 'job-catalog:clear-edit'
const GET_CHANNEL = 'job-catalog:get'
const PROMOTE_CHANNEL = 'job-catalog:promote'
const CONFIRMATION_CHANNEL = 'job-catalog:set-confirmation'
const KEY_CHANGE_CHANNEL = 'job-catalog:change-key'
const DEMOTE_CHANNEL = 'job-catalog:demote'
const SET_HIDDEN_CHANNEL = 'job-catalog:set-hidden'

function isRequest(value: unknown): value is SetJobsHiddenRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const { jobIds, hidden } = value as Partial<SetJobsHiddenRequest>
  return (
    Object.keys(value).length === 2 &&
    typeof hidden === 'boolean' &&
    Array.isArray(jobIds) &&
    jobIds.length >= 1 &&
    jobIds.length <= 500 &&
    Array.from(jobIds).every(isCatalogJobId)
  )
}

export function registerJobCatalogHandlers({
  ipcMain,
  resolveManagedDataRoot,
  resolveValidationEnvironment
}: Pick<
  MainIpcContext,
  'ipcMain' | 'resolveManagedDataRoot' | 'resolveValidationEnvironment'
>): string[] {
  async function assertUnclassified(
    dataRoot: string,
    version: string,
    stages: PromoteJobsRequest['stages']
  ): Promise<void> {
    const environment = await resolveValidationEnvironment(version)
    const taxonomyIds = groupedJobIds(
      await listTaxonomyJobGroups({ dataRoot, environment, version })
    )
    if (stages.some(({ jobId }) => taxonomyIds.has(jobId))) throw new Error('already-classified')
  }

  ipcMain.handle(SAVE_EDIT_CHANNEL, (_, request: unknown) => {
    const input = request as SaveJobDraftRequest
    if (!isVersion(input?.version)) throw new Error('Invalid job data version')
    return savePendingJobEdit({ dataRoot: resolveManagedDataRoot(), version: input.version }, input)
  })
  ipcMain.handle(CLEAR_EDIT_CHANNEL, (_, classKey: unknown) => {
    if (!isJobClassKey(classKey)) throw new Error('Invalid job class key')
    return clearPendingJobEdit(resolveManagedDataRoot(), classKey)
  })
  ipcMain.handle('job-catalog:acknowledge', (_, version: unknown, jobId: unknown) => {
    if (typeof version !== 'string' || !isVersion(version) || !isCatalogJobId(jobId))
      throw new Error('Invalid job change')
    return acknowledgeJobChange(resolveManagedDataRoot(), version, jobId)
  })
  ipcMain.handle(GET_CHANNEL, () => readJobCatalog(resolveManagedDataRoot()))
  ipcMain.handle(SET_HIDDEN_CHANNEL, (_, request: unknown) => {
    if (!isRequest(request)) throw new Error('Invalid job catalog set-hidden request')
    return setJobsHidden(resolveManagedDataRoot(), request)
  })
  ipcMain.handle(PROMOTE_CHANNEL, async (_, version: unknown, request: unknown) => {
    if (!isVersion(version)) throw new Error('Invalid job data version')
    const errors = validatePromotion(request)
    if (errors.length) throw new Error(errors.join(', '))
    const input = request as PromoteJobsRequest
    const dataRoot = resolveManagedDataRoot()
    return promoteJobs(dataRoot, input, async () => {
      const database = await readJobClassDatabase()
      if (!database?.classes.some(({ active }) => active))
        await assertUnclassified(dataRoot, version, input.stages)
      return database
    })
  })
  ipcMain.handle(ATTACH_CHANNEL, async (_, version: unknown, request: unknown) => {
    if (!isVersion(version)) throw new Error('Invalid job data version')
    const dataRoot = resolveManagedDataRoot()
    const input = request as AttachJobsRequest
    return attachJobs(dataRoot, input, async () => {
      const database = await readJobClassDatabase()
      if (!database?.classes.some(({ active }) => active) && Array.isArray(input?.stages))
        await assertUnclassified(dataRoot, version, input.stages)
      return database
    })
  })
  ipcMain.handle(ADD_WEAPON_CHANNEL, async (_, request: unknown) => {
    const dataRoot = resolveManagedDataRoot()
    return addPendingWeaponType(dataRoot, request, await listDatabaseWeaponTypes())
  })
  ipcMain.handle(CONFIRMATION_CHANNEL, (_, classKey: unknown, confirmed: unknown) => {
    if (!isJobClassKey(classKey) || (confirmed !== null && typeof confirmed !== 'boolean'))
      throw new Error('Invalid job confirmation request')
    return setJobConfirmation(resolveManagedDataRoot(), classKey, confirmed, readJobClassDatabase)
  })
  ipcMain.handle(KEY_CHANGE_CHANNEL, (_, from: unknown, to: unknown) => {
    if (!isJobClassKey(from) || typeof to !== 'string')
      throw new Error('Invalid job key change request')
    return queueJobClassKeyChange(resolveManagedDataRoot(), from, to, readJobClassDatabase)
  })
  ipcMain.handle(DEMOTE_CHANNEL, (_, classKey: unknown) => {
    if (typeof classKey !== 'string') throw new Error('unknown-class-key')
    return demoteClass(resolveManagedDataRoot(), classKey, readJobClassDatabase)
  })
  ipcMain.handle(ADD_AFFILIATION_CHANNEL, (_, request: unknown) =>
    addAffiliation(resolveManagedDataRoot(), request, readJobClassDatabase)
  )
  ipcMain.handle(ADD_RACE_CHANNEL, (_, request: unknown) =>
    addRace(resolveManagedDataRoot(), request, readJobClassDatabase)
  )
  return [
    'job-catalog:acknowledge',
    GET_CHANNEL,
    SAVE_EDIT_CHANNEL,
    CLEAR_EDIT_CHANNEL,
    SET_HIDDEN_CHANNEL,
    PROMOTE_CHANNEL,
    ATTACH_CHANNEL,
    ADD_WEAPON_CHANNEL,
    DEMOTE_CHANNEL,
    CONFIRMATION_CHANNEL,
    KEY_CHANGE_CHANNEL,
    ADD_AFFILIATION_CHANNEL,
    ADD_RACE_CHANNEL
  ]
}
