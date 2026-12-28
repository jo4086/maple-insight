// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { summarize, type Snapshot } from '../../../../shared/character-search'

import { ApiDocs, CharacterSearch } from './CharacterSearch'
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>
async function render(view: React.JSX.Element): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(container)
  await act(async () => root.render(view))
}
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})
it('조회 진행, JSON 표시, 히스토리 검색과 다시 열기', async () => {
  const snapshot: Snapshot = {
    characterName: '새이름',
    fetchedAt: new Date().toISOString(),
    ocid: 'abc',
    responses: { 'character/basic': { status: 200, data: { level: 100 } } }
  }
  const old = {
    ...snapshot,
    characterName: '이전',
    fetchedAt: '2026-01-01T00:00:00Z',
    responses: { 'character/basic': { status: 200, data: { level: 50 } } }
  }
  let progress: (value: string) => void
  let finish: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const read = vi.fn(async () => old)
  const history = vi
    .fn(async () => [
      { ...summarize(snapshot), file: 'new' },
      { ...summarize(old), file: 'old' }
    ])
    .mockResolvedValueOnce([])
  vi.stubGlobal('api', {
    character: {
      history,
      read,
      onProgress: (fn: typeof progress) => {
        progress = fn
        return vi.fn()
      },
      search: async () => {
        progress('1/35 character/basic')
        await pending
        return { snapshot }
      }
    }
  })
  await render(<CharacterSearch />)
  const [name, filter] = container.querySelectorAll('input')
  name.value = '새이름'
  act(() => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  expect(container.textContent).toContain('1/35 character/basic')
  await act(async () => finish())
  expect(container.querySelector('pre')?.textContent).toBe('{\n  "level": 100\n}')
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, '이전')
    filter.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelector('aside')?.textContent).not.toContain('새이름')
  await act(async () => container.querySelector<HTMLElement>('aside button[aria-pressed]')!.click())
  expect(read).toHaveBeenCalledWith('old')
  expect(container.querySelector('pre')?.textContent).toContain('50')
})
it('문서 프레임의 주소와 권한을 제한한다', async () => {
  await render(<ApiDocs />)
  const frame = container.querySelector('iframe')!
  expect(frame.src).toBe('https://openapi.nexon.com/ko/game/maplestory/')
  expect(frame.getAttribute('sandbox')).toBe(
    'allow-scripts allow-same-origin allow-popups allow-forms'
  )
})
