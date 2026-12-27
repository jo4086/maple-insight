// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import type { TooltipImage } from '../../../../shared/patch-tooltips'

import { PatchTooltipsView } from './PatchTooltipsView'

const images: TooltipImage[] = [
  { file: '스킬_1001[아델]_변경.png', skillId: '1001', job: '아델', kind: 'changed' },
  { file: '스킬_1002_추가.png', skillId: '1002', job: null, kind: 'added' }
]
const pick = vi.fn<typeof window.api.pickTooltipClient>()
const getImage = vi.fn<typeof window.api.getTooltipImage>()
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>

async function render(): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    getTooltipSettings: vi.fn().mockResolvedValue({ outputRoot: 'D:\\Game\\wzCompare' }),
    onTooltipCompareProgress: vi.fn().mockReturnValue(() => undefined),
    listTooltipResults: vi.fn().mockResolvedValue([
      {
        name: 'KMST-1.2.192_vs_KMST-1.2.193',
        changed: 1,
        added: 1,
        removed: 0,
        createdAt: '2026-12-26T04:32:10+09:00',
        seconds: 89.6
      }
    ]),
    listTooltipImages: vi.fn().mockResolvedValue(images),
    getTooltipImage: getImage.mockResolvedValue('data:image/png;base64,AA=='),
    pickTooltipClient: pick,
    runTooltipCompare: vi.fn()
  })
  root = createRoot(container)
  await act(async () => root.render(<PatchTooltipsView />))
  await act(async () => undefined)
}
const buttons = (label: string) =>
  Array.from(container.querySelectorAll('button')).filter(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === label
  )
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('최근 결과의 변경 툴팁을 보여 주고 추가 탭으로 바꾼다', async () => {
  await render()
  expect(container.querySelector('img')?.getAttribute('alt')).toBe('스킬 1001 툴팁')
  expect(container.textContent).toContain('왼쪽 이전 · 오른쪽 이번')
  await act(async () => buttons('추가 1')[0].click())
  await act(async () => undefined)
  expect(container.querySelector('img')?.getAttribute('alt')).toBe('스킬 1002 툴팁')
  expect(getImage).toHaveBeenLastCalledWith('KMST-1.2.192_vs_KMST-1.2.193', '스킬_1002_추가.png')
})

it('고른 두 클라이언트로 결과 이름을 제안한다', async () => {
  pick
    .mockResolvedValueOnce({
      folder: 'E:\\A',
      wzPath: 'E:\\A\\Data\\Base\\Base.wz',
      server: 'test',
      version: '1.2.192',
      label: 'KMST-1.2.192'
    })
    .mockResolvedValueOnce({
      folder: 'D:\\T',
      wzPath: 'D:\\T\\Data\\Base\\Base.wz',
      server: 'test',
      version: '1.2.193',
      label: 'KMST-1.2.193'
    })
  await render()
  const [older, newer] = buttons('폴더 고르기')
  await act(async () => older.click())
  await act(async () => newer.click())
  expect(container.querySelector<HTMLInputElement>('#tooltip-name')?.value).toBe(
    'KMST-1.2.192_vs_KMST-1.2.193'
  )
  expect(buttons('만들기')[0].disabled).toBe(false)
  expect(container.querySelector('[role="note"]')).toBeNull()
})

it('두 클라이언트가 같은 버전으로 읽히면 알린다', async () => {
  const same = {
    folder: 'E:\\A',
    wzPath: 'E:\\A\\Data\\Base\\Base.wz',
    server: 'test' as const,
    version: '1.2.192',
    label: 'KMST-1.2.192'
  }
  pick.mockResolvedValueOnce(same).mockResolvedValueOnce({ ...same, folder: 'D:\\T' })
  await render()
  const [older, newer] = buttons('폴더 고르기')
  await act(async () => older.click())
  await act(async () => newer.click())
  expect(container.querySelector('[role="note"]')?.textContent).toContain('같은 버전(KMST-1.2.192)')
})
