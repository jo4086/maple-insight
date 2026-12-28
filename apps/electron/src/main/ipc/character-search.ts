import { app, shell } from 'electron'

import { createCharacterService } from '../services/character-search'

import type { MainIpcContext } from './register'

export function registerCharacterHandlers({ ipcMain }: MainIpcContext): string[] {
  const service = createCharacterService(app.getPath('userData'), fetch, undefined, (path) =>
    shell.trashItem(path)
  )
  ipcMain.handle('character:search', ({ sender }, name: unknown) =>
    service.search(name, (text) => {
      if (!sender.isDestroyed()) sender.send('character:progress', text)
    })
  )
  ipcMain.handle('character:history', () => service.history())
  ipcMain.handle('character:read', (_, file: unknown) => service.read(file))
  ipcMain.handle('character:remove', (_, file: unknown) => service.remove(file))
  ipcMain.handle('character:open', (_, url: unknown) => {
    if (typeof url !== 'string' || !url.startsWith('https://openapi.nexon.com/'))
      throw new Error('잘못된 문서 주소입니다.')
    return shell.openExternal(url)
  })
  return [
    'character:search',
    'character:history',
    'character:read',
    'character:remove',
    'character:open'
  ]
}
