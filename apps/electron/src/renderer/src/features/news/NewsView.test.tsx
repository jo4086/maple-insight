// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { NewsView } from './NewsView'

const page = 'https://maplestory.nexon.com/News/Update'
const notice = {
  noticeId: 816,
  title: '업데이트 안내',
  url: page + '/816',
  date: '2026-12-25T10:00:00+09:00'
}
const list = vi.fn<typeof window.api.listUpdateNotices>()
const detail = vi.fn<typeof window.api.getUpdateNoticeDetail>()
const testList = vi.fn<typeof window.api.listTestworldNotices>()
const testDetail = vi.fn<typeof window.api.getTestworldNoticeDetail>()
const open = vi.fn().mockResolvedValue(undefined)
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>

async function render(): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listUpdateNotices: list,
    getUpdateNoticeDetail: detail,
    listTestworldNotices: testList,
    getTestworldNoticeDetail: testDetail,
    openOfficialPage: open
  })
  root = createRoot(container)
  await act(async () => root.render(<NewsView />))
}
async function click(label: string): Promise<void> {
  const button = Array.from(container.querySelectorAll('button')).find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === label
  )
  await act(async () => button!.click())
}
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.useRealTimers()
})
it('목록 날짜와 제목을 표시하고 공식 페이지와 행 버튼을 연결한다', async () => {
  list
    .mockResolvedValueOnce({ status: 'ok', notices: [notice], fetchedAt: 1 })
    .mockResolvedValueOnce({ status: 'ok', notices: [], fetchedAt: 2 })
  await render()
  expect(container.querySelector('li time')?.textContent).toBe('2026-12-25')
  await click('공식 업데이트 페이지')
  await click('공홈에서 보기')
  expect(open.mock.calls).toEqual([[page], [notice.url]])
  await click('새로고침')
  expect(list.mock.calls).toEqual([[{ refresh: false }], [{ refresh: true }]])
  expect(container.textContent).toContain('업데이트 공지가 없습니다.')
})
it('오류에서 다시 시도하면 키 없음도 구분한다', async () => {
  list
    .mockResolvedValueOnce({ status: 'error', message: '조회 실패' })
    .mockResolvedValueOnce({ status: 'no-key' })
  await render()
  expect(container.textContent).toContain('조회 실패')
  await click('다시 시도')
  expect(list).toHaveBeenLastCalledWith({ refresh: true })
  expect(container.textContent).toContain('NEXON_API_KEY가 설정되지 않았습니다')
})
it('조회 중에는 새로고침을 막는다', async () => {
  list.mockReturnValueOnce(new Promise(() => {}))
  await render()
  expect(container.textContent).toContain('불러오는 중')
  expect(container.querySelector('button[aria-label="새로고침"]:disabled')).toBeTruthy()
})
it('제목과 보기는 앱 안에서 본문을 열고 목록으로 돌아온다', async () => {
  list.mockResolvedValueOnce({ status: 'ok', notices: [notice], fetchedAt: 1 })
  detail.mockResolvedValue({
    status: 'ok',
    detail: { ...notice, contents: '<p>본문 내용</p>' }
  })
  await render()
  await click('보기')
  expect(detail).toHaveBeenCalledWith(816)
  const frame = container.querySelector('iframe')!
  // 찾기(Ctrl+F)를 위해 같은 출처로 두지만, 본문 스크립트는 막는다
  expect(frame.getAttribute('sandbox')).toBe(
    'allow-same-origin allow-popups allow-popups-to-escape-sandbox'
  )
  expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts')
  expect(frame.getAttribute('srcdoc')).toContain('<p>본문 내용</p>')
  expect(container.querySelector('ul')?.closest('[hidden]')).toBeTruthy()
  await click('공홈에서 보기')
  expect(open).toHaveBeenLastCalledWith(notice.url)
  await click('목록')
  expect(container.querySelector('iframe')).toBeNull()
  await click(notice.title)
  expect(detail).toHaveBeenCalledTimes(2)
  expect(container.querySelector('iframe')).toBeTruthy()
})
it('본문 실패에서 다시 시도한다', async () => {
  list.mockResolvedValueOnce({ status: 'ok', notices: [notice], fetchedAt: 1 })
  detail
    .mockResolvedValueOnce({ status: 'error', message: '본문 실패' })
    .mockResolvedValueOnce({ status: 'ok', detail: { ...notice, contents: '<p>재시도</p>' } })
  await render()
  await click('보기')
  expect(container.textContent).toContain('본문 실패')
  await click('다시 시도')
  expect(container.querySelector('iframe')?.getAttribute('srcdoc')).toContain('재시도')
})
const testNotice = {
  noticeId: 209,
  title: '클라이언트 1.2.209 릴리즈(메카닉 리마스터)',
  url: 'https://maplestory.nexon.com/testworld/news/all/209',
  date: '2026-12-12'
}
async function tab(label: string): Promise<void> {
  const button = Array.from(container.querySelectorAll('[role="tab"]')).find(
    (b) => b.textContent === label
  )
  await act(async () => (button as HTMLButtonElement).click())
}
it('테섭 탭은 테스트월드 목록 · 본문 · 공식 페이지를 쓴다', async () => {
  list.mockResolvedValue({ status: 'ok', notices: [notice], fetchedAt: 1 })
  testList.mockResolvedValue({ status: 'ok', notices: [testNotice], fetchedAt: 2 })
  testDetail.mockResolvedValue({
    status: 'ok',
    detail: { ...testNotice, contents: '<p>테섭 본문</p>' }
  })
  await render()
  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('본섭')
  await tab('테섭')
  expect(testList).toHaveBeenCalledWith({ refresh: false })
  expect(container.textContent).toContain(testNotice.title)
  expect(container.textContent).not.toContain(notice.title)
  await click('테스트월드 소식')
  expect(open).toHaveBeenLastCalledWith('https://maplestory.nexon.com/Testworld/News/All')
  await click('보기')
  expect(testDetail).toHaveBeenCalledWith(209)
  expect(detail).not.toHaveBeenCalled()
  expect(container.querySelector('iframe')?.getAttribute('srcdoc')).toContain('테섭 본문')
  await tab('본섭')
  expect(container.querySelector('iframe')).toBeNull()
  expect(container.textContent).toContain(notice.title)
})
it('켜져 있는 동안 주기적으로 다시 확인하고, 실패하면 보던 목록을 둔다', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date('2026-12-24T03:00:00Z')) // 목요일 12:00 KST → 30분 간격
  list
    .mockResolvedValueOnce({ status: 'ok', notices: [notice], fetchedAt: 1 })
    .mockResolvedValueOnce({ status: 'error', message: '실패' })
    .mockResolvedValueOnce({
      status: 'ok',
      notices: [{ ...notice, noticeId: 817, title: '새 공지' }],
      fetchedAt: 3
    })
  await render()
  await act(async () => vi.advanceTimersByTime(30 * 60_000))
  expect(list).toHaveBeenLastCalledWith({ refresh: true })
  expect(container.textContent).toContain(notice.title)
  await act(async () => vi.advanceTimersByTime(30 * 60_000))
  expect(list).toHaveBeenCalledTimes(3)
  expect(container.textContent).toContain('새 공지')
})
