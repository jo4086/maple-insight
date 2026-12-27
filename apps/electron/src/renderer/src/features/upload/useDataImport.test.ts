// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { useDataImport } from './useDataImport'

it('registers automatically, locks duplicate requests and retries without converting again', async () => {
  const version = '1.2.421'
  const refresh = vi.fn(async () => {})
  const notify = vi.fn()
  const api = {
    onDataDirectoryConversionProgress: () => () => {},
    getInstalledClientVersion: async () => null,
    onClientSkillTableExportProgress: () => () => {},
    exportClientSkillTables: vi.fn(async () => ({ name: version, path: 'source' })),
    convertDataDirectory: vi.fn(async ({ sessionId }) => ({
      status: 'success',
      summary: { sessionId, targetVersion: version }
    })),
    registerSavedGameData: vi
      .fn()
      .mockResolvedValueOnce({ status: 'failed', message: 'offline' })
      .mockResolvedValueOnce({ status: 'registered', changes: null })
  }
  vi.stubGlobal('api', api)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.createElement('div'))
  let state!: ReturnType<typeof useDataImport>
  function Harness() {
    state = useDataImport('', refresh, vi.fn(), notify)
    return null
  }
  try {
    await act(async () => root.render(createElement(Harness)))
    await act(async () => state.exportFromClient({ folder: 'D:\\T', version }))
    expect(api.exportClientSkillTables).toHaveBeenCalledWith({ folder: 'D:\\T', version })
    await act(async () => {
      await Promise.all([state.convert(), state.convert()])
    })
    expect(state.conversionResult?.status).toBe('success')
    expect(state.registration).toMatchObject({ status: 'failed' })
    expect(notify).not.toHaveBeenCalled()
    await act(async () => {
      await Promise.all([state.retry(), state.retry()])
    })
    expect(api.convertDataDirectory).toHaveBeenCalledTimes(1)
    expect(api.registerSavedGameData).toHaveBeenCalledTimes(2)
    expect(api.registerSavedGameData.mock.calls[0]).toEqual(api.registerSavedGameData.mock.calls[1])
    expect(refresh).toHaveBeenCalledWith(version)
    expect(notify).toHaveBeenCalledWith(version, { status: 'registered', changes: null })
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
