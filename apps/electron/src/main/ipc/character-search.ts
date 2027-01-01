import { join, resolve } from 'node:path'

import { app, shell } from 'electron'

import {
  listEquipment,
  getEquipment,
  equipmentSetNames,
  equipmentIcons,
  equipmentUiIcons,
  matchEquipment
} from '../services/equipment'
import { createCharacterService } from '../services/character-search'
import { createHyperRankerService } from '../services/hyper-rankers'

import type { MainIpcContext } from './register'

export function registerCharacterHandlers(context: MainIpcContext): string[] {
  const { ipcMain } = context
  const sourceArgs = (version: string) =>
    [context.resolveManagedDataRoot(), version, context.resolveVisibleVersion] as const
  ipcMain.handle('equipment:list', (_, version) => listEquipment(...sourceArgs(version)))
  ipcMain.handle('equipment:sets', (_, version) => equipmentSetNames(...sourceArgs(version)))
  ipcMain.handle('equipment:get', (_, version, id) => getEquipment(id, ...sourceArgs(version)))
  function iconRoot() {
    const root = process.env.MAPLE_EQUIPMENT_ICON_ROOT
    return root
      ? resolve(root)
      : !app.isPackaged
        ? resolve(app.getAppPath(), '..', '..', 'tools/maple-skill-extractor/output/equipment')
        : join(app.getPath('userData'), 'equipment-icons')
  }
  ipcMain.handle('equipment:icons', (_, ids) => equipmentIcons(iconRoot(), ids))
  ipcMain.handle('equipment:ui-icons', () => equipmentUiIcons(iconRoot()))
  ipcMain.handle('equipment:match', (_, request) =>
    matchEquipment(request, context.resolveManagedDataRoot(), context.resolveVisibleVersion)
  )
  const service = createCharacterService(app.getPath('userData'), fetch, undefined, (path) =>
    shell.trashItem(path)
  )
  ipcMain.handle('character:search', ({ sender }, name: unknown) =>
    service.search(name, (text) => {
      if (!sender.isDestroyed()) sender.send('character:progress', text)
    })
  )
  ipcMain.handle('character:history', () => service.history())
  const rankers = createHyperRankerService(() => context.resolveManagedDataRoot())
  ipcMain.handle('hyper-rankers:summary', (_, className: unknown) => rankers.summary(className))
  ipcMain.handle('hyper-rankers:collect-all', ({ sender }, classNames: unknown, limit: unknown) =>
    rankers.collectAll(classNames, limit, (text) => {
      if (!sender.isDestroyed()) sender.send('hyper-rankers:progress', text)
    })
  )
  ipcMain.handle('hyper-rankers:collect', ({ sender }, className: unknown, limit: unknown) =>
    rankers.collect(className, limit, (text) => {
      if (!sender.isDestroyed()) sender.send('hyper-rankers:progress', text)
    })
  )
  ipcMain.handle('character:read', (_, file: unknown) => service.read(file))
  ipcMain.handle('character:remove', (_, file: unknown) => service.remove(file))
  ipcMain.handle('character:open', (_, url: unknown) => {
    if (typeof url !== 'string' || !url.startsWith('https://openapi.nexon.com/'))
      throw new Error('잘못된 문서 주소입니다.')
    return shell.openExternal(url)
  })
  return [
    'equipment:list',
    'equipment:sets',
    'equipment:get',
    'equipment:icons',
    'equipment:ui-icons',
    'equipment:match',
    'character:search',
    'character:history',
    'hyper-rankers:summary',
    'hyper-rankers:collect',
    'hyper-rankers:collect-all',
    'character:read',
    'character:remove',
    'character:open'
  ]
}
