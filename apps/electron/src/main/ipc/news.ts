import { BrowserWindow } from 'electron'

import type { UpdateOptions } from '../../shared/news'
import { openOfficialPage } from '../app/official-page-window'
import { createNoticeDetailService, createNoticeService } from '../services/news/nexon-notices'

import type { MainIpcContext } from './register'

export function registerNewsHandlers({ ipcMain }: MainIpcContext): string[] {
  const list = createNoticeService()
  const detail = createNoticeDetailService()
  ipcMain.handle('news:list-updates', (_, options?: UpdateOptions) => list(options))
  ipcMain.handle('news:get-update-detail', (_, noticeId: unknown) =>
    detail(typeof noticeId === 'number' ? noticeId : NaN)
  )
  ipcMain.handle('news:open-official', (event, url: string) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent || event.senderFrame !== event.sender.mainFrame)
      throw new Error('잘못된 창 요청입니다.')
    return openOfficialPage(parent, url)
  })
  return ['news:list-updates', 'news:get-update-detail', 'news:open-official']
}
