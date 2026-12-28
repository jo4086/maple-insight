import { shell } from 'electron'
import { expect, it, vi } from 'vitest'

import { docsUrl } from '../../shared/character-search'

import { registerCharacterHandlers } from './character-search'
import type { MainIpcContext } from './register'
vi.mock('electron', () => ({ app: { getPath: () => '.' }, shell: { openExternal: vi.fn() } }))
it('IPC에서 잘못된 이름, 경로, 외부 주소를 거절한다', async () => {
  const handlers: Record<string, (event: unknown, value: unknown) => unknown> = {}
  registerCharacterHandlers({
    ipcMain: {
      handle: (name: string, fn: (typeof handlers)[string]) => {
        handlers[name] = fn
      }
    }
  } as unknown as MainIpcContext)
  expect(await handlers['character:search']({}, {})).toHaveProperty('message')
  await expect(handlers['character:read']({}, '../a.json')).rejects.toThrow()
  for (const url of [
    'https://openapi.nexon.com.evil/',
    'file:///a',
    'https://openapi.nexon.com@evil/'
  ])
    expect(() => handlers['character:open']({}, url)).toThrow()
  expect(shell.openExternal).not.toHaveBeenCalled()
  handlers['character:open']({}, docsUrl)
  expect(shell.openExternal).toHaveBeenCalledWith(docsUrl)
})
