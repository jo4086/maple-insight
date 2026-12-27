// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import type { PatchDetail, PatchSkill } from '../../../../shared/patch-view'

import { PatchView } from './PatchView'

const skill = (over: Partial<PatchSkill>): PatchSkill => ({
  skillId: '400031058',
  jobId: '4001',
  name: '볼텍스 스피어',
  status: 'confirmed',
  kind: 'changed',
  parts: ['level'],
  invisible: false,
  before: { name: '볼텍스 스피어', desc: '', level: '30', levelDesc: '데미지 868%' },
  after: { name: '볼텍스 스피어', desc: '', level: '30', levelDesc: '데미지 1194%' },
  commons: [],
  notes: [
    {
      noticeId: 812,
      heading: null,
      changes: [
        { text: '데미지가 868%에서 1194%로 증가됩니다.', numbers: [{ from: '868', to: '1194' }] }
      ]
    }
  ],
  ...over
})
const detail: PatchDetail = {
  environment: 'production',
  version: '1.2.419',
  previous: '1.2.417',
  notices: [
    {
      noticeId: 812,
      title: '클라이언트 1.2.419 업데이트 안내 (스킬 조정)',
      date: '2026-11-12T10:00:00+09:00',
      url: 'x'
    }
  ],
  jobs: [{ job: '윈드브레이커', skills: [skill({})] }],
  unannounced: [
    skill({
      skillId: '13001099',
      name: '내부 사본',
      status: 'unannounced',
      notes: [],
      invisible: true
    })
  ],
  unmatched: [{ noticeId: 812, job: '비숍', heading: null, name: '속죄의 낙인' }],
  quietJobs: ['히어로']
}
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>
async function render(tooltip = false): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listPatches: vi.fn().mockResolvedValue({
      status: 'ok',
      offline: false,
      patches: [
        {
          environment: 'production',
          version: '1.2.419',
          previous: '1.2.417',
          notices: detail.notices
        }
      ]
    }),
    getPatchDetail: vi.fn().mockResolvedValue({ status: 'ok', detail }),
    listTooltipImages: vi.fn(async (name: string) =>
      tooltip && name === 'KMS-1.2.417_vs_KMS-1.2.419'
        ? [{ file: '스킬_400031058_변경.png', skillId: '400031058', job: null, kind: 'changed' }]
        : []
    ),
    getTooltipImage: vi.fn().mockResolvedValue('data:image/png;base64,AA==')
  })
  root = createRoot(container)
  await act(async () => root.render(<PatchView />))
  for (let i = 0; i < 4; i++) await act(async () => undefined)
}
const click = async (label: string) => {
  const b = Array.from(container.querySelectorAll('button')).find((x) =>
    x.textContent?.startsWith(label)
  )
  await act(async () => b!.click())
}
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('공지 직업의 변경 스킬과 공지 줄 수치를 보여 준다', async () => {
  await render()
  expect(container.textContent).toContain('윈드브레이커')
  expect(container.querySelector('s')?.textContent).toBe('868')
  expect(container.querySelector('article b')?.textContent).toBe('1194')
  expect(container.textContent).toContain('변경 전 · 30레벨')
  await click('공지 없는 데이터 변경')
  expect(container.textContent).toContain('내부 사본')
  await click('스킬을 못 찾은 공지 줄')
  expect(container.textContent).toContain('속죄의 낙인')
})

it('같은 패치의 툴팁 결과가 있으면 이미지로 보여 준다', async () => {
  await render(true)
  for (let i = 0; i < 3; i++) await act(async () => undefined)
  expect(container.querySelector('article img')?.getAttribute('alt')).toBe('볼텍스 스피어 툴팁')
})
