import {
  isCatalogJobId,
  validatePromotion,
  type PromoteJobsRequest,
  type SetJobsHiddenRequest
} from '../../shared/job-catalog'
import {
  demoteClass,
  promoteJobs,
  readJobCatalog,
  setJobsHidden
} from '../services/jobs/job-catalog'
import { listTaxonomyJobGroups } from '../services/jobs/job-data'
import { groupedJobIds } from '../services/jobs/promoted-job-groups'

import { isVersion } from './job-data'
import type { MainIpcContext } from './register'

const GET_CHANNEL = 'job-catalog:get'
const PROMOTE_CHANNEL = 'job-catalog:promote'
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
    const environment = await resolveValidationEnvironment(version)
    const taxonomyIds = groupedJobIds(
      await listTaxonomyJobGroups({ dataRoot, environment, version })
    )
    if (input.stages.some(({ jobId }) => taxonomyIds.has(jobId)))
      throw new Error('already-classified')

    return promoteJobs(dataRoot, input)
  })
  ipcMain.handle(DEMOTE_CHANNEL, (_, classKey: unknown) => {
    if (typeof classKey !== 'string') throw new Error('unknown-class-key')
    return demoteClass(resolveManagedDataRoot(), classKey)
  })
  return [GET_CHANNEL, SET_HIDDEN_CHANNEL, PROMOTE_CHANNEL, DEMOTE_CHANNEL]
}
