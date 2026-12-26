import type { PatchDetailResult, PatchListResult } from '../../shared/patch-view'
import { createNoticeService, fetchRawNoticeDetail } from '../services/news/nexon-notices'
import { createPatchView } from '../services/patch-view/patch-view'

import type { MainIpcContext } from './register'

export function registerPatchViewHandlers(context: MainIpcContext): string[] {
  const listNotices = createNoticeService()
  const view = createPatchView({
    dataRoot: () => context.resolveManagedDataRoot(),
    listNotices: () => listNotices({ refresh: false }),
    fetchDetail: (noticeId) => fetchRawNoticeDetail(noticeId),
    loadJobs: async () => {
      const { listJobClasses } = await import('@maple/db/admin')
      return (await listJobClasses()) as unknown as {
        displayName: string
        advancements: { jobId: string }[]
      }[]
    },
    loadModules: async () => ({
      notice: await import('@maple/db/admin/notice-skills'),
      patch: await import('@maple/db/admin/skill-patch')
    })
  })
  context.ipcMain.handle('patch-view:list', (_, refresh?: unknown): Promise<PatchListResult> =>
    view.list(refresh === true)
  )
  context.ipcMain.handle('patch-view:detail', (_, version: unknown): Promise<PatchDetailResult> => {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version))
      return Promise.resolve({ status: 'error', message: '잘못된 버전입니다.' })
    return view.detail(version)
  })
  return ['patch-view:list', 'patch-view:detail']
}
