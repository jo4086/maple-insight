import type { Wcr2Status, Wcr2UpdateResult } from '../../shared/wcr2'
import { getWcr2Status, updateWcr2 } from '../services/wcr2/wcr2-update'

import type { MainIpcContext } from './register'

const statusChannel = 'wcr2:status'
const updateChannel = 'wcr2:update'
export const WCR2_UPDATE_PROGRESS_CHANNEL = 'wcr2:update:progress'

export function registerWcr2Handlers(context: MainIpcContext): string[] {
  context.ipcMain.handle(statusChannel, (_event, force?: unknown): Promise<Wcr2Status> =>
    getWcr2Status(force === true)
  )

  context.ipcMain.handle(updateChannel, (event): Promise<Wcr2UpdateResult> =>
    updateWcr2((progress) => {
      if (!event.sender.isDestroyed()) event.sender.send(WCR2_UPDATE_PROGRESS_CHANNEL, progress)
    })
  )

  return [statusChannel, updateChannel]
}
