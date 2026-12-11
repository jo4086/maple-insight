import { applyJobDb, previewJobDb } from '../services/jobs/job-db-apply'

import type { MainIpcContext } from './register'

export function registerJobDbHandlers({
  ipcMain,
  resolveManagedDataRoot
}: MainIpcContext): string[] {
  const preview = 'job-db:preview'
  const apply = 'job-db:apply'
  ipcMain.handle(preview, () => previewJobDb({ dataRoot: resolveManagedDataRoot() }))
  ipcMain.handle(apply, (_, hash: unknown) => {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error('유효하지 않은 DB 반영 미리보기입니다.')
    }
    return applyJobDb({ dataRoot: resolveManagedDataRoot() }, hash)
  })
  return [preview, apply]
}
