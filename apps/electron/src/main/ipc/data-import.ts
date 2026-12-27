import { open, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname } from 'node:path'

import { app, BrowserWindow, dialog } from 'electron'

import type {
  ClientSkillTableExportProgress,
  DataDirectoryConversionProgress,
  DataDirectoryConversionRequest,
  DataDirectoryConversionResult,
  DataDirectoryInfo,
  DataFileConversionProgress,
  DataFileConversionRequest,
  DataFileConversionResult
} from '../../shared/data-import'
import type { TooltipClient } from '../../shared/patch-tooltips'
import { exportClientSkillTables } from '../services/import/client-skill-tables'
import { convertDataFile, DataFileConversionError } from '../services/import/data-conversion'
import {
  convertDataDirectory,
  inspectDataDirectory
} from '../services/import/data-directory-conversion'
import { classifyDataFile, type DataFileClassification } from '../services/import/typesafe'
import { detectInstalledClientVersion } from '../services/skills/client-version'
import { describeClient } from '../services/skills/describe-client'
import { resolveWzPath } from '../services/skills/extractor-runtime'
import {
  commitDataVersionWorkspace,
  discardDataVersionWorkspace,
  prepareDataVersionWorkspace,
  type PreparedDataVersionWorkspace
} from '../services/versions/data-version-workspace'
import { registerSavedGameData, type SavedGameData } from '../services/versions/game-data-sync'
import { savedPatchInfo } from '../services/versions/patch-history'

import type { MainIpcContext } from './register'

const OPEN_DATA_FILE_CHANNEL = 'data-file:open'
const OPEN_DATA_DIRECTORY_CHANNEL = 'data-directory:open'
const CLASSIFY_DATA_FILE_CHANNEL = 'data-file:classify'
const CONVERT_DATA_FILE_CHANNEL = 'data-file:convert'
const CANCEL_DATA_FILE_CONVERSION_CHANNEL = 'data-file:convert:cancel'
const DATA_FILE_CONVERSION_PROGRESS_CHANNEL = 'data-file:convert:progress'
const CONVERT_DATA_DIRECTORY_CHANNEL = 'data-directory:convert'
const DATA_DIRECTORY_CONVERSION_PROGRESS_CHANNEL = 'data-directory:convert:progress'
const EXPORT_CLIENT_SKILL_TABLES_CHANNEL = 'client-skill-tables:export'
const PICK_CLIENT_CHANNEL = 'client-skill-tables:pick-client'
const versionPattern = /^\d+\.\d+\.\d+$/

/** 골라 둔 클라이언트에서 추출하는 요청 { folder, version }. 없으면 설치된 클라이언트에서 추출한다. */
function parseClientExportRequest(value: unknown): { folder: string; version: string } | undefined {
  if (value === undefined || value === null) return undefined
  const request = value as Record<string, unknown>
  if (
    typeof value !== 'object' ||
    typeof request.folder !== 'string' ||
    !request.folder.trim() ||
    typeof request.version !== 'string' ||
    !versionPattern.test(request.version)
  )
    throw new Error('클라이언트 경로와 버전(예: 1.2.192)을 확인하세요.')
  return { folder: request.folder, version: request.version }
}
export const CLIENT_SKILL_TABLE_EXPORT_PROGRESS_CHANNEL = 'client-skill-tables:export:progress'
const DATA_FILE_PREVIEW_BYTES = 16 * 1024

type DataFileInfo = {
  name: string
  path: string
  format: 'csv' | 'json'
  size: number
  modifiedAt: string
}

async function readDataFilePreview(filePath: string): Promise<string> {
  const file = await open(filePath, 'r')

  try {
    const buffer = Buffer.alloc(DATA_FILE_PREVIEW_BYTES)
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)

    return buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await file.close()
  }
}

function operationKey(senderId: number, sessionId: string): string {
  return `${senderId}:${sessionId}`
}

function isConversionRequest(value: unknown): value is DataFileConversionRequest {
  if (!value || typeof value !== 'object') return false

  const request = value as Partial<DataFileConversionRequest>
  return (
    typeof request.sessionId === 'string' &&
    typeof request.filePath === 'string' &&
    typeof request.targetVersion === 'string'
  )
}

function isDirectoryConversionRequest(value: unknown): value is DataDirectoryConversionRequest {
  if (!value || typeof value !== 'object') return false

  const request = value as Partial<DataDirectoryConversionRequest>
  return (
    typeof request.sessionId === 'string' &&
    typeof request.directoryPath === 'string' &&
    typeof request.targetVersion === 'string' &&
    (request.releasedOn === null || typeof request.releasedOn === 'string')
  )
}

export function registerDataImportHandlers(context: MainIpcContext): string[] {
  const {
    ipcMain,
    selectedDataFilePaths,
    selectedDataDirectoryPaths,
    activeConversions,
    resolveManagedDataRoot
  } = context

  let extraction:
    { directory: string; version: string; minor: number; patchedAt: string } | undefined
  const saved = new WeakMap<Electron.WebContents, SavedGameData & { sessionId: string }>()
  const registering = new Set<string>()
  ipcMain.handle('data-directory:register', async (event, sessionId: unknown) => {
    const data = saved.get(event.sender)
    if (!data || data.sessionId !== sessionId) throw new Error('저장한 버전을 찾을 수 없습니다.')
    if (registering.has(data.version)) throw new Error('이미 DB 등록 중입니다.')
    registering.add(data.version)
    try {
      return await registerSavedGameData(data)
    } catch {
      return {
        status: 'failed',
        message: 'DB 등록에 실패했습니다. DB 연결과 저장된 게임 데이터 파일을 확인해 주세요.'
      }
    } finally {
      registering.delete(data.version)
    }
  })

  ipcMain.handle(OPEN_DATA_FILE_CHANNEL, async (): Promise<DataFileInfo | null> => {
    const result = await dialog.showOpenDialog({
      title: '게임 데이터 파일 선택',
      properties: ['openFile'],
      filters: [{ name: '게임 데이터', extensions: ['csv', 'json'] }]
    })

    const filePath = result.filePaths[0]
    if (result.canceled || !filePath) return null

    const fileStat = await stat(filePath)
    const extension = extname(filePath).toLowerCase()
    selectedDataFilePaths.clear()
    selectedDataFilePaths.add(filePath)

    return {
      name: basename(filePath),
      path: filePath,
      format: extension === '.csv' ? 'csv' : 'json',
      size: fileStat.size,
      modifiedAt: fileStat.mtime.toISOString()
    }
  })

  ipcMain.handle(OPEN_DATA_DIRECTORY_CHANNEL, async (): Promise<DataDirectoryInfo | null> => {
    const result = await dialog.showOpenDialog({
      title: '버전 데이터 폴더 선택',
      properties: ['openDirectory']
    })

    const directoryPath = result.filePaths[0]
    if (result.canceled || !directoryPath) return null

    const directory = await inspectDataDirectory(directoryPath)
    const { resolveGameDataVersion } = await import('@maple/db/game-data-version')
    const version = resolveGameDataVersion(directory.name)
    extraction = undefined
    selectedDataDirectoryPaths.clear()
    selectedDataDirectoryPaths.add(directoryPath)
    return {
      ...directory,
      detectedVersion: version.version,
      environment: version.environment
    }
  })

  ipcMain.handle(
    CLASSIFY_DATA_FILE_CHANNEL,
    async (_, filePath: string): Promise<DataFileClassification> => {
      if (typeof filePath !== 'string' || !selectedDataFilePaths.has(filePath)) {
        throw new Error('Native dialog에서 선택하지 않은 파일은 분석할 수 없습니다.')
      }

      const extension = extname(filePath).toLowerCase()
      if (extension !== '.csv' && extension !== '.json') {
        throw new Error('CSV 또는 JSON 파일만 분석할 수 있습니다.')
      }

      const preview = await readDataFilePreview(filePath)

      return classifyDataFile({
        fileName: basename(filePath),
        format: extension === '.csv' ? 'csv' : 'json',
        preview
      })
    }
  )

  ipcMain.handle(
    CONVERT_DATA_FILE_CHANNEL,
    async (event, request: unknown): Promise<DataFileConversionResult> => {
      if (!isConversionRequest(request)) {
        throw new Error('파일 변환 요청 형식이 올바르지 않습니다.')
      }

      if (!selectedDataFilePaths.has(request.filePath)) {
        throw new Error('Native dialog에서 선택하지 않은 파일은 변환할 수 없습니다.')
      }

      const key = operationKey(event.sender.id, request.sessionId)
      if (activeConversions.has(key)) {
        throw new Error('이미 실행 중인 파일 변환 세션입니다.')
      }

      const controller = new AbortController()
      activeConversions.set(key, controller)
      const abortWhenRendererCloses = (): void => controller.abort()
      event.sender.once('destroyed', abortWhenRendererCloses)

      try {
        const summary = await convertDataFile({
          sessionId: request.sessionId,
          sourcePath: request.filePath,
          targetVersion: request.targetVersion,
          workspaceRoot: app.getPath('userData'),
          signal: controller.signal,
          onProgress: (progress: DataFileConversionProgress) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send(DATA_FILE_CONVERSION_PROGRESS_CHANNEL, progress)
            }
          }
        })

        return { status: 'success', summary }
      } catch (error) {
        if (error instanceof DataFileConversionError) {
          const cancelled = error.issues.some(({ code }) => code === 'CANCELLED')
          return {
            status: cancelled ? 'cancelled' : 'failed',
            sessionId: request.sessionId,
            issues: error.issues
          }
        }

        throw error
      } finally {
        activeConversions.delete(key)
        event.sender.off('destroyed', abortWhenRendererCloses)
      }
    }
  )

  ipcMain.handle(
    CONVERT_DATA_DIRECTORY_CHANNEL,
    async (event, request: unknown): Promise<DataDirectoryConversionResult> => {
      if (!isDirectoryConversionRequest(request)) {
        throw new Error('폴더 변환 요청 형식이 올바르지 않습니다.')
      }

      if (!selectedDataDirectoryPaths.has(request.directoryPath)) {
        throw new Error('Native dialog에서 선택하지 않은 폴더는 변환할 수 없습니다.')
      }

      const patch =
        extraction?.directory === request.directoryPath &&
        extraction.version === request.targetVersion
          ? extraction
          : undefined
      const key = operationKey(event.sender.id, request.sessionId)
      if (activeConversions.has(key)) {
        throw new Error('이미 실행 중인 폴더 변환 세션입니다.')
      }

      const controller = new AbortController()
      activeConversions.set(key, controller)
      const abortWhenRendererCloses = (): void => controller.abort()
      event.sender.once('destroyed', abortWhenRendererCloses)
      let prepared: PreparedDataVersionWorkspace | undefined
      let temporarySessionDirectory: string | undefined

      try {
        const { parseGameDataReleaseDate, resolveGameDataVersion } =
          await import('@maple/db/game-data-version')
        const version = resolveGameDataVersion(request.targetVersion)
        if (request.releasedOn) parseGameDataReleaseDate(request.releasedOn)
        const summary = await convertDataDirectory({
          sessionId: request.sessionId,
          directoryPath: request.directoryPath,
          targetVersion: request.targetVersion,
          workspaceRoot: app.getPath('userData'),
          signal: controller.signal,
          onProgress: (progress: DataDirectoryConversionProgress) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send(DATA_DIRECTORY_CONVERSION_PROGRESS_CHANNEL, progress)
            }
          }
        })
        temporarySessionDirectory = dirname(summary.outputPath)
        prepared = await context.serializeVersionMutation(async () => {
          const workspace = await prepareDataVersionWorkspace({
            patch,
            dataRoot: resolveManagedDataRoot(),
            sessionId: request.sessionId,
            sourceDirectory: request.directoryPath,
            conversion: summary,
            environment: version.environment,
            releasedOn: request.releasedOn
          })

          await commitDataVersionWorkspace(workspace).catch(async (error) => {
            await discardDataVersionWorkspace(workspace)
            throw error
          })
          return workspace
        })
        // An already saved version keeps the release date recorded when it was first saved.
        const releasedOn = prepared.alreadySaved
          ? (prepared.savedReleasedOn ?? null)
          : request.releasedOn
        saved.set(event.sender, {
          sessionId: request.sessionId,
          version: request.targetVersion,
          environment: version.environment,
          releasedOn,
          dir: prepared.jsonDirectory
        })

        return {
          status: 'success',
          summary: {
            ...summary,
            managedData: {
              versionDirectory: prepared.versionDirectory,
              csvDirectory: prepared.csvDirectory,
              jsonDirectory: prepared.jsonDirectory,
              manifestPath: prepared.manifestPath
            },
            versionRegistration: {
              environment: version.environment,
              releasedOn,
              alreadySaved: !!prepared.alreadySaved
            }
          }
        }
      } catch (error) {
        if (prepared) await discardDataVersionWorkspace(prepared)
        if (error instanceof DataFileConversionError) {
          const cancelled = error.issues.some(({ code }) => code === 'CANCELLED')
          return {
            status: cancelled ? 'cancelled' : 'failed',
            sessionId: request.sessionId,
            issues: error.issues
          }
        }

        return {
          status: 'failed',
          sessionId: request.sessionId,
          issues: [
            {
              severity: 'error',
              code: 'VERSION_IMPORT_FAILED',
              message: error instanceof Error ? error.message : String(error)
            }
          ]
        }
      } finally {
        if (temporarySessionDirectory) {
          await rm(temporarySessionDirectory, { recursive: true, force: true })
        }
        activeConversions.delete(key)
        event.sender.off('destroyed', abortWhenRendererCloses)
      }
    }
  )

  ipcMain.handle(CANCEL_DATA_FILE_CONVERSION_CHANNEL, (event, sessionId: unknown): boolean => {
    if (typeof sessionId !== 'string') return false

    const controller = activeConversions.get(operationKey(event.sender.id, sessionId))
    if (!controller) return false

    controller.abort()
    return true
  })

  let clientExportActive = false

  /**
   * 설치된 클라이언트에서 직업·스킬 CSV 6개를 추출해 버전 이름 폴더에 두고, 그 폴더를 선택한 것으로 등록한다.
   * 이후 변환·버전 등록은 폴더를 직접 고른 경우와 같은 `data-directory:convert` 흐름을 탄다.
   */
  // 폴더 선택(2026-12-27): CSV 폴더가 아니라 클라이언트 폴더를 골라 Base.wz를 찾는다.
  ipcMain.handle(PICK_CLIENT_CHANNEL, async (event): Promise<TooltipClient | null> => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options = { title: '클라이언트 폴더 선택', properties: ['openDirectory' as const] }
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    const folder = result.filePaths[0]
    if (result.canceled || !folder) return null
    return describeClient(folder)
  })

  ipcMain.handle(
    EXPORT_CLIENT_SKILL_TABLES_CHANNEL,
    async (event, request?: unknown): Promise<DataDirectoryInfo> => {
      const fromPath = parseClientExportRequest(request)
      if (clientExportActive) throw new Error('이미 클라이언트 데이터를 추출하고 있습니다.')
      if (activeConversions.size > 0)
        throw new Error('변환이 진행 중일 때는 클라이언트에서 추출할 수 없습니다.')
      clientExportActive = true
      try {
        // 경로를 주면 그 클라이언트(백업 · 테섭)에서, 아니면 설치된 본섭에서 추출한다.
        const wzPath = fromPath
          ? (await describeClient(fromPath.folder)).wzPath
          : await resolveWzPath()
        const client = await detectInstalledClientVersion(wzPath)
        if (!fromPath && client.status !== 'detected')
          throw new Error(`설치된 클라이언트 버전을 확인할 수 없습니다: ${client.reason}`)
        const versionText =
          fromPath?.version ?? (client.status === 'detected' ? client.version : '')
        const { resolveGameDataVersion } = await import('@maple/db/game-data-version')
        const version = resolveGameDataVersion(versionText)
        const result = await exportClientSkillTables(
          versionText,
          (progress: ClientSkillTableExportProgress) => {
            if (!event.sender.isDestroyed())
              event.sender.send(CLIENT_SKILL_TABLE_EXPORT_PROGRESS_CHANNEL, progress)
          },
          fromPath ? wzPath : undefined
        )
        const directory = await inspectDataDirectory(result.directory)
        const info = await savedPatchInfo(
          resolveManagedDataRoot(),
          version.environment,
          version.version
        )
        // 입력한 버전이 Patcher.log 버전과 다르면(로그가 갱신되지 않은 클라이언트) 패치 정보를 쓰지 않는다.
        const patch =
          client.status === 'detected' && client.version === versionText ? client : undefined
        const minor = patch?.minor ?? null
        const patchedAt = patch?.patchedAt ?? null
        extraction =
          minor !== null && patchedAt
            ? { directory: result.directory, version: version.version, minor, patchedAt }
            : undefined
        selectedDataDirectoryPaths.clear()
        selectedDataDirectoryPaths.add(result.directory)
        return {
          ...directory,
          clientPatch: patch
            ? { minor, patchedAt, patchKind: patch.patchKind, savedReleasedOn: info?.releasedOn }
            : undefined,
          detectedVersion: version.version,
          environment: version.environment
        }
      } finally {
        clientExportActive = false
      }
    }
  )

  return [
    'data-directory:register',
    PICK_CLIENT_CHANNEL,
    EXPORT_CLIENT_SKILL_TABLES_CHANNEL,
    OPEN_DATA_FILE_CHANNEL,
    OPEN_DATA_DIRECTORY_CHANNEL,
    CLASSIFY_DATA_FILE_CHANNEL,
    CONVERT_DATA_FILE_CHANNEL,
    CONVERT_DATA_DIRECTORY_CHANNEL,
    CANCEL_DATA_FILE_CONVERSION_CHANNEL
  ]
}
