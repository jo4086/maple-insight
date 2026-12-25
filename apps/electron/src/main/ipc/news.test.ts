import { expect, it, vi } from 'vitest'

import { isOfficialUrl, openOfficialPage } from '../app/official-page-window'

const mocks = vi.hoisted(() => ({
  external: vi.fn().mockResolvedValue(undefined),
  child: {
    loadURL: vi.fn(),
    isDestroyed: () => false,
    isMinimized: () => false,
    show: vi.fn(),
    focus: vi.fn(),
    webContents: { on: vi.fn(), setWindowOpenHandler: vi.fn() }
  }
}))
vi.mock('electron', () => ({
  BrowserWindow: vi.fn(
    class {
      constructor() {
        return mocks.child
      }
    }
  ),
  shell: { openExternal: mocks.external }
}))
const page = 'https://maplestory.nexon.com/News/Update'
const parent = {} as Electron.BrowserWindow

it.each([
  'http://maplestory.nexon.com/',
  'https://example.com',
  'https://maplestory.nexon.com.evil.com',
  'https://maplestory.nexon.com:8888',
  'invalid'
])('공식 창에서 %s 거부', async (url) => {
  expect(isOfficialUrl(url)).toBe(false)
  await expect(openOfficialPage(parent, url)).rejects.toThrow()
})
it('공식 목록과 공지를 격리된 한 창에 열고 외부 HTTPS만 브라우저로 보낸다', async () => {
  const { BrowserWindow } = await import('electron')
  await openOfficialPage(parent, page)
  await openOfficialPage(parent, page + '/816')
  expect(BrowserWindow).toHaveBeenCalledTimes(1)
  expect(BrowserWindow).toHaveBeenCalledWith(
    expect.objectContaining({
      parent,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
  )
  const { child, external } = mocks
  expect(child.loadURL.mock.calls).toEqual([[page], [page + '/816']])
  expect(child.focus).toHaveBeenCalledTimes(2)
  const guard = child.webContents.on.mock.calls.find(([name]) => name === 'will-navigate')![1]
  const popup = child.webContents.setWindowOpenHandler.mock.calls[0][0]
  const event = { preventDefault: vi.fn() }
  guard(event, page)
  expect(event.preventDefault).not.toHaveBeenCalled()
  guard(event, 'https://example.com/')
  guard(event, 'http://example.com/')
  expect(event.preventDefault).toHaveBeenCalledTimes(2)
  expect(popup({ url: 'https://example.org/' })).toEqual({ action: 'deny' })
  expect(popup({ url: 'file:///tmp' })).toEqual({ action: 'deny' })
  expect(external.mock.calls).toEqual([['https://example.com/'], ['https://example.org/']])
})
