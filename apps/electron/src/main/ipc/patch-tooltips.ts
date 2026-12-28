import { BrowserWindow, dialog } from 'electron'

import type {
  TooltipClient,
  TooltipImage,
  TooltipResultSummary,
  TooltipRunRequest,
  TooltipSettings
} from '../../shared/patch-tooltips'
import {
  describeClient,
  listTooltipImages,
  listTooltipResults,
  readTooltipImage,
  readSkillTooltip,
  renderSkillTooltips,
  resolveTooltipOutputRoot,
  runTooltipCompare
} from '../services/tooltips/patch-tooltips'

import type { MainIpcContext } from './register'
import { validateStatRequest } from './skill-stats'

export const PATCH_TOOLTIP_PROGRESS_CHANNEL = 'patch-tooltips:run:progress'

function isRunRequest(value: unknown): value is TooltipRunRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const r = value as Record<string, unknown>
  return (
    Object.keys(r).length === 3 &&
    typeof r.oldFolder === 'string' &&
    typeof r.newFolder === 'string' &&
    typeof r.name === 'string'
  )
}

export function registerPatchTooltipHandlers(context: MainIpcContext): string[] {
  const { ipcMain } = context
  const read = 'skill-stats:read'
  const render = 'skill-stats:render'
  async function server(version: string) {
    return (await context.resolveValidationEnvironment(version)) === 'test' ? 'KMST' : 'KMS'
  }
  context.ipcMain.handle(read, async (_, value: unknown) => {
    const { version, skillIds } = validateStatRequest(value)
    if (skillIds.length !== 1) throw new Error('툴팁 하나만 요청하세요.')
    return readSkillTooltip(await server(version), version, skillIds[0])
  })
  context.ipcMain.handle(render, async (event, value: unknown) => {
    const request = validateStatRequest(value)
    return renderSkillTooltips(await server(request.version), request, (message) => {
      if (!event.sender.isDestroyed()) event.sender.send('skill-stats:progress', message)
    })
  })

  ipcMain.handle('patch-tooltips:settings', (): TooltipSettings => ({
    outputRoot: resolveTooltipOutputRoot()
  }))
  ipcMain.handle('patch-tooltips:pick-client', async (event): Promise<TooltipClient | null> => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options = { title: '클라이언트 폴더 선택', properties: ['openDirectory' as const] }
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    const folder = result.filePaths[0]
    if (result.canceled || !folder) return null
    return describeClient(folder)
  })
  ipcMain.handle('patch-tooltips:run', (event, value: unknown): Promise<TooltipResultSummary> => {
    if (!isRunRequest(value)) throw new Error('Invalid patch tooltip request')
    return runTooltipCompare(value, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send(PATCH_TOOLTIP_PROGRESS_CHANNEL, progress)
    })
  })
  ipcMain.handle('patch-tooltips:list', (): Promise<TooltipResultSummary[]> => listTooltipResults())
  ipcMain.handle('patch-tooltips:images', (_, name: unknown): Promise<TooltipImage[]> => {
    if (typeof name !== 'string') throw new Error('Invalid result name')
    return listTooltipImages(name)
  })
  ipcMain.handle('patch-tooltips:image', (_, name: unknown, file: unknown): Promise<string> => {
    if (typeof name !== 'string' || typeof file !== 'string') throw new Error('Invalid image')
    return readTooltipImage(name, file)
  })
  return [
    read,
    render,
    'patch-tooltips:settings',
    'patch-tooltips:pick-client',
    'patch-tooltips:run',
    'patch-tooltips:list',
    'patch-tooltips:images',
    'patch-tooltips:image'
  ]
}
