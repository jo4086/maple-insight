import type { IpcMain } from 'electron'

import type { MainProcessRuntime } from '../app/runtime'

import { registerCharacterHandlers } from './character-search'
import { registerDataImportHandlers } from './data-import'
import { registerDataVersionHandlers } from './data-versions'
import { registerJobCatalogHandlers } from './job-catalog'
import { registerJobDataHandlers } from './job-data'
import { registerJobDbHandlers } from './job-db'
import { registerJobEditorDraftHandlers } from './job-editor-drafts'
import { registerNewsHandlers } from './news'
import { registerPatchTooltipHandlers } from './patch-tooltips'
import { registerPatchViewHandlers } from './patch-view'
import { registerRawDataDiffHandlers } from './raw-data-diff'
import { registerScreenshotHandlers } from './screenshot'
import { registerSkillDataHandlers } from './skill-data'
import { registerSkillGroupHandlers } from './skill-groups'
import { registerSkillImageHandlers } from './skill-images'
import { registerValidationHandlers } from './validation'
import { registerWcr2Handlers } from './wcr2'

export interface MainIpcContext extends MainProcessRuntime {
  ipcMain: IpcMain
}

export function registerIpcHandlers(context: MainIpcContext): () => void {
  const channels = [
    ...registerCharacterHandlers(context),
    ...registerNewsHandlers(context),
    ...registerPatchTooltipHandlers(context),
    ...registerPatchViewHandlers(context),
    ...registerJobDataHandlers(context),
    ...registerJobCatalogHandlers(context),
    ...registerJobDbHandlers(context),
    ...registerJobEditorDraftHandlers(context),
    ...registerSkillDataHandlers(context),
    ...registerSkillGroupHandlers(context),
    ...registerSkillImageHandlers(context),
    ...registerRawDataDiffHandlers(context),
    ...registerDataVersionHandlers(context),
    ...registerValidationHandlers(context),
    ...registerDataImportHandlers(context),
    ...registerScreenshotHandlers(context),
    ...registerWcr2Handlers(context)
  ]

  return () => {
    for (const channel of channels) context.ipcMain.removeHandler(channel)
  }
}
