import { isCatalogJobId, type SetJobsHiddenRequest } from '../../shared/job-catalog'
import { readJobCatalog, setJobsHidden } from '../services/jobs/job-catalog'

import type { MainIpcContext } from './register'

const GET_CHANNEL = 'job-catalog:get'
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
  resolveManagedDataRoot
}: MainIpcContext): string[] {
  ipcMain.handle(GET_CHANNEL, () => readJobCatalog(resolveManagedDataRoot()))
  ipcMain.handle(SET_HIDDEN_CHANNEL, (_, request: unknown) => {
    if (!isRequest(request)) throw new Error('Invalid job catalog set-hidden request')
    return setJobsHidden(resolveManagedDataRoot(), request)
  })
  return [GET_CHANNEL, SET_HIDDEN_CHANNEL]
}
