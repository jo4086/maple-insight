import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { it, expect, vi } from 'vitest'

import { registerDataImportHandlers } from './data-import'
import type { MainIpcContext } from './register'
import { registerSkillImageHandlers } from './skill-images'

const fixture = vi.hoisted(() => ({
  root: '',
  directory: '',
  selected: '',
  wz: '',
  register: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getPath: () => fixture.root },
  dialog: { showOpenDialog: async () => ({ filePaths: [fixture.selected] }) }
}))
vi.mock('@maple/db/game-data-version', () => ({
  resolveGameDataVersion: (version: string) => ({ version, environment: 'production' }),
  parseGameDataReleaseDate: vi.fn()
}))
vi.mock('../services/versions/game-data-sync', () => ({ registerSavedGameData: fixture.register }))
vi.mock('../services/import/client-skill-tables', () => ({
  exportClientSkillTables: async () => ({ directory: fixture.directory })
}))
vi.mock('../services/skills/extractor-runtime', () => ({ resolveWzPath: async () => fixture.wz }))
vi.mock('../services/skills/skill-images', () => ({ resolveWzPath: async () => fixture.wz }))
vi.mock('../services/jobs/job-data', () => ({ listJobData: vi.fn() }))

it('registers a directly selected saved version and clears the patch notice only after client comparison', async () => {
  const version = '1.2.417'
  const root = await mkdtemp(join(tmpdir(), 'maple-patch-ipc-'))
  fixture.root = root
  fixture.directory = join(root, 'export', version)
  fixture.wz = join(root, 'Data', 'Base', 'Base.wz')
  await writeFile(join(root, 'Patcher.log'), '11-24  21:31\n(00417_03 -> 00417_04)')
  await mkdir(fixture.directory, { recursive: true })
  await writeFile(join(fixture.directory, 'ms_job.csv'), 'jobID,jobName\n1,hero\n')
  const handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>()
  const context = {
    ipcMain: { handle: handlers.set.bind(handlers) },
    selectedDataDirectoryPaths: new Set(),
    activeConversions: new Map(),
    resolveManagedDataRoot: () => root,
    serializeVersionMutation: (run: () => Promise<unknown>) => run()
  } as unknown as MainIpcContext
  registerDataImportHandlers(context)
  registerSkillImageHandlers(context)
  const sender = { id: 1, once: vi.fn(), off: vi.fn(), isDestroyed: () => false, send: vi.fn() }
  const invoke = (channel: string, input?: unknown) => handlers.get(channel)!({ sender }, input)
  const convert = (directoryPath: string, sessionId = randomUUID(), releasedOn = '2026-12-15') =>
    invoke('data-directory:convert', {
      directoryPath,
      sessionId,
      targetVersion: version,
      releasedOn
    })
  fixture.selected = fixture.directory
  await invoke('data-directory:open')
  expect(await convert(fixture.directory, randomUUID(), '2026-11-19')).toMatchObject({
    status: 'success'
  })
  fixture.selected = join(root, 'production', version)
  await invoke('data-directory:open')
  const id = randomUUID()
  expect(await convert(fixture.selected, id)).toMatchObject({
    summary: { versionRegistration: { alreadySaved: true } }
  })
  await invoke('data-directory:register', id)
  expect(fixture.register).toHaveBeenCalledWith(
    expect.objectContaining({
      version,
      dir: join(fixture.selected, 'json'),
      releasedOn: '2026-11-19'
    })
  )
  expect(await invoke('skill-images:client-version')).toMatchObject({ needsPatchCheck: true })
  expect(await invoke('client-skill-tables:export')).toMatchObject({
    clientPatch: { minor: 4, savedReleasedOn: '2026-11-19' }
  })
  expect(await convert(fixture.directory)).toMatchObject({ status: 'success' })
  expect(await invoke('skill-images:client-version')).toMatchObject({ needsPatchCheck: false })
})
