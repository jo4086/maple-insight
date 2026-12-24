import type {
  ExtractAllSkillImagesRequest,
  ExtractSkillImagesRequest,
  ExtractSkillImagesResult,
  InstalledClientVersion,
  ListSkillImagesRequest,
  SkillImageData,
  SkillImageIdentity
} from '../../shared/skill-images'
import { listJobData } from '../services/jobs/job-data'
import { detectInstalledClientVersion } from '../services/skills/client-version'
import { unchangedSkills } from '../services/skills/skill-image-reuse'
import {
  extractAllSkillImages,
  extractSkillImages,
  listSkillImageData,
  resolveWzPath
} from '../services/skills/skill-images'
import { savedPatchInfo } from '../services/versions/patch-history'

import type { MainIpcContext } from './register'

const listChannel = 'skill-images:list'
const extractChannel = 'skill-images:extract'
const extractAllChannel = 'skill-images:extract-all'
const clientVersionChannel = 'skill-images:client-version'
export const SKILL_IMAGE_EXTRACTION_PROGRESS_CHANNEL = 'skill-images:extract:progress'
const versionPattern = /^\d+\.\d+\.\d+$/
const jobIdPattern = /^\d{1,7}$/ // 링크용 80만번대 jobID(6자리)도 받는다
const skillIdPattern = /^\d{1,10}$/
let extractionActive = false

function isSkillImageIdentity(value: unknown): value is SkillImageIdentity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const identity = value as Record<string, unknown>
  return (
    Object.keys(identity).length === 2 &&
    typeof identity.jobId === 'string' &&
    jobIdPattern.test(identity.jobId) &&
    typeof identity.skillId === 'string' &&
    skillIdPattern.test(identity.skillId)
  )
}

function isExtractRequest(value: unknown): value is ExtractSkillImagesRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const request = value as Record<string, unknown>
  return (
    Object.keys(request).length === 2 &&
    typeof request.version === 'string' &&
    versionPattern.test(request.version) &&
    typeof request.representativeJobId === 'string' &&
    jobIdPattern.test(request.representativeJobId)
  )
}

function isExtractAllRequest(value: unknown): value is ExtractAllSkillImagesRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const request = value as Record<string, unknown>
  return (
    Object.keys(request).length === 1 &&
    typeof request.version === 'string' &&
    versionPattern.test(request.version)
  )
}

function isListRequest(value: unknown): value is ListSkillImagesRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const request = value as Record<string, unknown>
  return (
    Object.keys(request).length === 2 &&
    typeof request.version === 'string' &&
    versionPattern.test(request.version) &&
    Array.isArray(request.identities) &&
    request.identities.length <= 100 &&
    request.identities.every(isSkillImageIdentity)
  )
}

export function registerSkillImageHandlers(context: MainIpcContext): string[] {
  context.ipcMain.handle(listChannel, async (_, value: unknown): Promise<SkillImageData[]> => {
    if (!isListRequest(value)) throw new Error('Invalid skill image request')
    // 이 버전에 아직 없는 이미지는 원본이 같은 이전 버전 이미지를 쓴다.
    return listSkillImageData(value.version, value.identities, undefined, (from, skillIds) =>
      unchangedSkills(
        context.resolveManagedDataRoot(),
        context.resolveVisibleVersion,
        value.version,
        from,
        skillIds
      )
    )
  })

  context.ipcMain.handle(
    extractChannel,
    async (_, value: unknown): Promise<ExtractSkillImagesResult> => {
      if (!isExtractRequest(value)) throw new Error('Invalid skill image extraction request')
      if (extractionActive) throw new Error('이미 다른 스킬 이미지 추출 작업이 진행 중입니다.')
      extractionActive = true
      try {
        const environment = await context.resolveValidationEnvironment(value.version)
        const snapshot = await listJobData({
          dataRoot: context.resolveManagedDataRoot(),
          environment,
          version: value.version
        })
        const group = snapshot.jobGroups.find(
          ({ representativeJobId }) => representativeJobId === value.representativeJobId
        )
        if (!group) throw new Error('선택한 직업을 현재 버전에서 찾을 수 없습니다.')
        return await extractSkillImages(
          value.version,
          group.advancements.map(({ jobId }) => jobId)
        )
      } finally {
        extractionActive = false
      }
    }
  )

  context.ipcMain.handle(
    extractAllChannel,
    async (event, value: unknown): Promise<ExtractSkillImagesResult> => {
      if (!isExtractAllRequest(value)) throw new Error('Invalid skill image extraction request')
      if (extractionActive) throw new Error('이미 다른 스킬 이미지 추출 작업이 진행 중입니다.')
      extractionActive = true
      try {
        return await extractAllSkillImages(value.version, (progress) => {
          if (!event.sender.isDestroyed())
            event.sender.send(SKILL_IMAGE_EXTRACTION_PROGRESS_CHANNEL, progress)
        })
      } finally {
        extractionActive = false
      }
    }
  )

  context.ipcMain.handle(clientVersionChannel, async (): Promise<InstalledClientVersion> => {
    let wzPath: string
    try {
      wzPath = await resolveWzPath()
    } catch (error) {
      return { status: 'unknown', reason: (error as Error).message }
    }
    const client = await detectInstalledClientVersion(wzPath)
    if (client.status !== 'detected' || client.minor === null) return client
    const info = await savedPatchInfo(
      context.resolveManagedDataRoot(),
      client.server === 'test' ? 'test' : 'production',
      client.version
    )
    return {
      ...client,
      needsPatchCheck: !!info && !info.patches.some((p) => p.minor === client.minor)
    }
  })

  return [listChannel, extractChannel, extractAllChannel, clientVersionChannel]
}
