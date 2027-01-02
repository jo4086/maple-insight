import { BrowserWindow } from 'electron'

import type { UpdateOptions } from '../../shared/news'
import { openOfficialPage } from '../app/official-page-window'
import { createClientReleaseWatch } from '../services/news/client-release-watch'
import { createApiDocsWatch, readApiDocsLog } from '../services/nexon/api-docs'
import { createApiNoticeWatch } from '../services/nexon/api-notices'
import { createNoticeDetailService, createNoticeService } from '../services/news/nexon-notices'
import { createTestworldService } from '../services/news/testworld-notices'

import type { MainIpcContext } from './register'

export function registerNewsHandlers({
  ipcMain,
  resolveManagedDataRoot
}: MainIpcContext): string[] {
  const list = createNoticeService()
  const detail = createNoticeDetailService()
  const testworld = createTestworldService()
  const checkReleases = createClientReleaseWatch({
    loadDb: () => import('@maple/db/admin/client-release'),
    liveNotices: () => list({ refresh: true }),
    testNotices: () => testworld.list({ refresh: true })
  })
  ipcMain.handle('news:check-releases', () => checkReleases())
  const checkApiDocs = createApiDocsWatch(() => resolveManagedDataRoot())
  ipcMain.handle('news:check-api-docs', () => checkApiDocs())
  ipcMain.handle('news:api-docs-log', () => readApiDocsLog(resolveManagedDataRoot()))
  const checkApiNotices = createApiNoticeWatch(() => resolveManagedDataRoot())
  ipcMain.handle('news:check-api-notices', () => checkApiNotices())
  ipcMain.handle('news:list-updates', (_, options?: UpdateOptions) => list(options))
  ipcMain.handle('news:list-testworld', (_, options?: UpdateOptions) => testworld.list(options))
  ipcMain.handle('news:get-testworld-detail', (_, noticeId: unknown) =>
    testworld.detail(typeof noticeId === 'number' ? noticeId : NaN)
  )
  ipcMain.handle('news:get-update-detail', (_, noticeId: unknown) =>
    detail(typeof noticeId === 'number' ? noticeId : NaN)
  )
  ipcMain.handle('news:open-official', (event, url: string) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent || event.senderFrame !== event.sender.mainFrame)
      throw new Error('잘못된 창 요청입니다.')
    return openOfficialPage(parent, url)
  })
  return [
    'news:list-updates',
    'news:get-update-detail',
    'news:list-testworld',
    'news:get-testworld-detail',
    'news:check-releases',
    'news:check-api-docs',
    'news:api-docs-log',
    'news:check-api-notices',
    'news:open-official'
  ]
}
