import type {
  CopySelectedJobDraftRecoveryRequest,
  CopySelectedJobDraftRecoveryResult,
  JobDataSnapshot,
  JobDraftRecoveryPreview,
  SkillJobList
} from '../../shared/job-data'
import { isJobDataVersion as isVersion } from '../../shared/job-editor-drafts'
import {
  copySelectedJobDraftRecovery,
  listJobData,
  previewJobDraftRecovery
} from '../services/jobs/job-data'
import {
  readSkillJobCache,
  toSkillJobList,
  writeSkillJobCache
} from '../services/jobs/skill-job-cache'

import type { MainIpcContext } from './register'

export { isVersion }

const LIST_JOB_DATA_CHANNEL = 'job-data:list'
const LIST_SKILL_JOBS_CHANNEL = 'skill-jobs:list'
const PREVIEW_JOB_DRAFT_RECOVERY_CHANNEL = 'job-data:draft-recovery:preview'
const COPY_SELECTED_JOB_DRAFT_RECOVERY_CHANNEL = 'job-data:draft-recovery:copy-selected'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SHA256_PATTERN = /^[a-f0-9]{64}$/
const JOB_ID_PATTERN = /^\d{1,5}$/

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isCopySelectedJobDraftRecoveryRequest(
  value: unknown
): value is CopySelectedJobDraftRecoveryRequest {
  if (!isObject(value)) return false
  const keys = Object.keys(value)
  return (
    keys.length === 4 &&
    keys.every((key) => ['version', 'recoveryId', 'sourceSha256', 'jobId'].includes(key)) &&
    isVersion(value.version) &&
    typeof value.recoveryId === 'string' &&
    UUID_PATTERN.test(value.recoveryId) &&
    typeof value.sourceSha256 === 'string' &&
    SHA256_PATTERN.test(value.sourceSha256) &&
    typeof value.jobId === 'string' &&
    JOB_ID_PATTERN.test(value.jobId)
  )
}

export function registerJobDataHandlers(context: MainIpcContext): string[] {
  const { ipcMain, resolveManagedDataRoot, resolveValidationEnvironment } = context

  ipcMain.handle(LIST_JOB_DATA_CHANNEL, async (_, version: unknown): Promise<JobDataSnapshot> => {
    if (typeof version !== 'string' || !isVersion(version))
      throw new Error('Invalid job data version')
    const environment = await resolveValidationEnvironment(version)
    const dataRoot = resolveManagedDataRoot()
    const snapshot = await listJobData({ dataRoot, environment, version })
    // DB에서 새로 읽을 때마다 스킬 페이지용 캐시를 갱신한다(직업 수정 · 확정 뒤 다시 읽는 흐름 포함).
    await writeSkillJobCache(dataRoot, version, snapshot).catch(() => false)
    return snapshot
  })

  // 스킬 페이지: 저장된 버전별 직업 목록을 바로 쓰고, 없을 때만 DB에서 읽어 저장한다.
  ipcMain.handle(LIST_SKILL_JOBS_CHANNEL, async (_, version: unknown): Promise<SkillJobList> => {
    if (typeof version !== 'string' || !isVersion(version))
      throw new Error('Invalid job data version')
    const dataRoot = resolveManagedDataRoot()
    const cached = await readSkillJobCache(dataRoot, version)
    if (cached) return cached
    const environment = await resolveValidationEnvironment(version)
    const snapshot = await listJobData({ dataRoot, environment, version })
    await writeSkillJobCache(dataRoot, version, snapshot).catch(() => false)
    return toSkillJobList(snapshot)
  })

  ipcMain.handle(
    PREVIEW_JOB_DRAFT_RECOVERY_CHANNEL,
    async (_, version: unknown): Promise<JobDraftRecoveryPreview> => {
      if (typeof version !== 'string' || !isVersion(version))
        throw new Error('Invalid job data version')
      const environment = await resolveValidationEnvironment(version)
      return previewJobDraftRecovery({
        dataRoot: resolveManagedDataRoot(),
        environment,
        version
      })
    }
  )

  ipcMain.handle(
    COPY_SELECTED_JOB_DRAFT_RECOVERY_CHANNEL,
    async (_, request: unknown): Promise<CopySelectedJobDraftRecoveryResult> => {
      if (!isCopySelectedJobDraftRecoveryRequest(request))
        throw new Error('Invalid copy job draft recovery request')
      const environment = await resolveValidationEnvironment(request.version)
      const { changeSetId, record } = await copySelectedJobDraftRecovery(
        {
          dataRoot: resolveManagedDataRoot(),
          environment,
          version: request.version
        },
        request
      )
      return { changeSetId, recordId: record.recordId, revision: record.revision }
    }
  )

  return [
    LIST_JOB_DATA_CHANNEL,
    LIST_SKILL_JOBS_CHANNEL,
    PREVIEW_JOB_DRAFT_RECOVERY_CHANNEL,
    COPY_SELECTED_JOB_DRAFT_RECOVERY_CHANNEL
  ]
}
