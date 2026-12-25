import { BrowserWindow } from 'electron'

import type { UpdateOptions } from '../../shared/news'
import { openOfficialPage } from '../app/official-page-window'
import { createNoticeService } from '../services/news/nexon-notices'

import type { MainIpcContext } from './register'

export function registerNewsHandlers({ ipcMain }: MainIpcContext): string[] {
  const list = createNoticeService()
  ipcMain.handle('news:list-updates', (_, options?: UpdateOptions) => list(options))
  ipcMain.handle('news:open-official', (event, url: string) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent || event.senderFrame !== event.sender.mainFrame)
      throw new Error('잘못된 창 요청입니다.')
    return openOfficialPage(parent, url)
  })
  return ['news:list-updates', 'news:open-official']
}
