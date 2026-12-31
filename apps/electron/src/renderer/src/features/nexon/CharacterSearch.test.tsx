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
function mockView() {
  const listeners = new Map<string, (value?: string) => void>()
  const previous = window.api
  window.api = {
    ...previous,
    view: {
      on: (channel: string, listener: (value?: string) => void) => {
        listeners.set(channel, listener)
        return () => listeners.delete(channel)
      }
    }
  } as typeof window.api
  return (channel: string, value?: string) => act(() => listeners.get(channel)?.(value))
}

it('문서 프레임의 주소와 권한을 제한한다', async () => {
  mockView()
  await render(<ApiDocs />)
  const frame = container.querySelector('iframe')!
  expect(frame.src).toBe('https://openapi.nexon.com/ko/game/maplestory/')
  expect(frame.getAttribute('sandbox')).toBe(
    'allow-scripts allow-same-origin allow-popups allow-forms'
  )
})

it('Ctrl+휠로 확대하고 Ctrl+Shift+F · Esc로 전체 화면을 켜고 끈다', async () => {
  const emit = mockView()
  await render(<ApiDocs />)
  const frame = () => container.querySelector('iframe')!
  emit('zoom', 'in')
  emit('zoom', 'in')
  expect(frame().style.zoom).toBe('1.2')
  expect(container.textContent).toContain('120%')
  emit('zoom-reset')
  expect(frame().style.zoom).toBe('1')
  emit('fullscreen')
  expect(container.querySelector('.fixed.inset-0 iframe')).toBeTruthy()
  emit('escape')
  expect(container.querySelector('.fixed.inset-0')).toBeNull()
})
it('Ctrl+F로 JSON을 검색하고 Enter로 다음 엔드포인트의 일치까지 이동한다', async () => {
  const snapshot: Snapshot = {
    characterName: '검색',
    fetchedAt: new Date().toISOString(),
    ocid: 'abc',
    responses: {
      'character/basic': { status: 200, data: { level: 100 } },
      'character/stat': {
        status: 200,
        data: {
          final_stat: [
            { stat_name: '크리티컬 확률', stat_value: '100' },
            { stat_name: '크리티컬 데미지', stat_value: '108.5' }
          ]
        }
      },
      'character/hyper-stat': { status: 200, data: { stat_type: '크리티컬 확률' } }
    }
  }
  vi.stubGlobal('api', {
    character: {
      history: async () => [],
      read: async () => snapshot,
      onProgress: () => vi.fn(),
      search: async () => ({ snapshot })
    }
  })
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => fn())
  await render(<CharacterSearch />)
  container.querySelector('input')!.value = '검색'
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true }))
  })
  const box = container.querySelector<HTMLInputElement>('input[aria-label="JSON 검색"]')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      box,
      '크리티컬 확률'
    )
    box.dispatchEvent(new Event('input', { bubbles: true }))
  })
  // basic에는 없음: 0/0 · 전체 2개, 목록에 엔드포인트별 개수
  expect(container.querySelector('[aria-label="검색 결과"]')?.textContent).toBe('0/0 · 전체 2개')
  expect(container.textContent).toContain('character/stat(1)')
  const enter = (shiftKey = false) =>
    act(() => {
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey, bubbles: true }))
    })
  enter()
  expect(container.querySelector('mark[data-active]')?.textContent).toBe('크리티컬 확률')
  expect(container.querySelector('[aria-pressed="true"]')?.textContent).toContain('character/stat')
  enter()
  expect(container.querySelector('[aria-pressed="true"]')?.textContent).toContain('hyper-stat')
  enter(true)
  expect(container.querySelector('[aria-pressed="true"]')?.textContent).toContain('character/stat')
})
it('새로고침은 다시 조회한 뒤 이전 기록을 교체하고, 실패하면 남긴다', async () => {
  const old: Snapshot = {
    characterName: '토끼',
    fetchedAt: '2026-01-01T00:00:00Z',
    ocid: 'abc',
    responses: { 'character/basic': { status: 200, data: { level: 1 } } }
  }
  const fresh = { ...old, fetchedAt: '2026-01-02T00:00:00Z' }
  const remove = vi.fn(async () => {})
  const search = vi
    .fn()
    .mockResolvedValueOnce({ message: '실패' })
    .mockResolvedValueOnce({ snapshot: fresh })
  vi.stubGlobal('api', {
    character: {
      history: async () => [{ ...summarize(old), file: 'old' }],
      read: async () => old,
      remove,
      search,
      onProgress: () => vi.fn()
    }
  })
  await render(<CharacterSearch />)
  const button = () => container.querySelector<HTMLElement>('[aria-label="토끼 다시 조회"]')!
  await act(async () => button().click())
  expect(search).toHaveBeenCalledWith('토끼')
  expect(remove).not.toHaveBeenCalled()
  await act(async () => button().click())
  expect(remove).toHaveBeenCalledWith('old')
})

vi.mock('../../app/WorkspaceContext', () => ({
  useWorkspace: () => ({ version: { currentVersion: '1.2.422' } })
}))
it('장비 데이터가 없어도 API 장비를 표시하고 마우스가 벗어나면 닫는다', async () => {
  const item = {
    item_equipment_slot: '모자',
    item_name: '테스트 모자',
    starforce: '12',
    potential_option_grade: '에픽',
    potential_option_1: 'STR +6%'
  }
  const snapshot = {
    characterName: '테스트',
    fetchedAt: new Date().toISOString(),
    ocid: 'abc',
    responses: { 'character/item-equipment': { status: 200, data: { item_equipment: [item] } } }
  }
  const matchEquipment = vi.fn(async () => null)
  vi.stubGlobal('api', {
    matchEquipment,
    character: {
      history: async () => [],
      onProgress: () => vi.fn(),
      search: async () => ({ snapshot })
    }
  })
  await render(<CharacterSearch />)
  container.querySelector('input')!.value = '테스트'
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  const button = (name: string) =>
    Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.startsWith(name))!
  await act(async () => button('장비').click())
  expect(matchEquipment).toHaveBeenCalledWith({ version: '1.2.422', items: [item] })
  expect(container.textContent).toContain('장비 데이터 없음(1.2.422)')
  const row = Array.from(container.querySelectorAll('span')).find(
    (s) => s.textContent === '테스트 모자'
  )!
  act(() => {
    row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  expect(document.querySelector('[role=tooltip]')?.textContent).toContain('STR +6%')
  act(() => {
    row.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
  })
  expect(document.querySelector('[role=tooltip]')).toBeNull()
  act(() => button('API 응답').click())
  expect(container.querySelector('pre')).toBeTruthy()
})
