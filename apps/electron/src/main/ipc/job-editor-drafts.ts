import {
  clearJobEditorDraft,
  listJobEditorDrafts,
  readJobEditorDraft,
  writeJobEditorDraft
} from '../services/jobs/job-editor-drafts'

import type { MainIpcContext } from './register'

export function registerJobEditorDraftHandlers({
  ipcMain,
  resolveManagedDataRoot
}: Pick<MainIpcContext, 'ipcMain' | 'resolveManagedDataRoot'>): string[] {
  ipcMain.handle('job-editor-drafts:write', (_, input: unknown) =>
    writeJobEditorDraft(resolveManagedDataRoot(), input)
  )
  ipcMain.handle('job-editor-drafts:read', (_, classKey: unknown) =>
    readJobEditorDraft(resolveManagedDataRoot(), classKey)
  )
  ipcMain.handle('job-editor-drafts:clear', (_, classKey: unknown) =>
    clearJobEditorDraft(resolveManagedDataRoot(), classKey)
  )
  ipcMain.handle('job-editor-drafts:list', () => listJobEditorDrafts(resolveManagedDataRoot()))
  return [
    'job-editor-drafts:write',
    'job-editor-drafts:read',
    'job-editor-drafts:clear',
    'job-editor-drafts:list'
  ]
}
