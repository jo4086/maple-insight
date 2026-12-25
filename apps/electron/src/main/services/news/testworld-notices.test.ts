import { afterEach, expect, it, vi } from 'vitest'

import {
  createTestworldService,
  parseTestworldDetail,
  parseTestworldList,
  testworldUrl
} from './testworld-notices'

// 2026-12-26 공식 페이지 구조를 줄인 것
const row = (id: number, title: string, date: string) => `
  <li><p><a href="/testworld/news/all/${id}"><em><img src="x.png" alt="" /></em>
  <span> ${title}</span></a></p>
  <div class="heart_date"><dl><dt><img src="d.png" alt="시계 아이콘" /></dt><dd>${date}</dd></dl></div></li>`
const listHtml = `<div class="news_board"><ul>
  ${row(213, '[패치완료] 12/15(화) ver1.2.209 마이너(2) 패치', '2026.12.15')}
  ${row(212, '<em class="modify_common" data-modifytime="2026-12-15 17:35">수정2</em> 클라이언트 1.2.209 패치노트 &amp; 안내', '2026.12.14')}
  ${row(209, '클라이언트 1.2.209 릴리즈(메카닉 리마스터)', '2026.12.12')}
</ul></div><a href="/Testworld/News/All?page=2">2</a>`
const detailHtml = `
  <p class="qs_title" style="margin-top:30px"><em class="notice_icon"><img src="i.png" alt="" /></em><span>클라이언트 1.2.209 릴리즈(메카닉 리마스터)</span></p>
  <p class="last"><img src="d.png" alt="작성 시간" />2026.12.12</p>
  <div class="qs_text"><div class="new_board_con"><div class="se-contents"><div><img src="http://file.nexon.com/a.png"></div><a href="https://example.com/x" target="_self">링크</a></div></div></div>
  <div class="page_move"></div>`

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('목록에서 번호 · 제목 · 날짜를 읽고 「수정」 표시를 뗀다', () => {
  expect(parseTestworldList(listHtml)).toEqual([
    {
      noticeId: 213,
      title: '[패치완료] 12/15(화) ver1.2.209 마이너(2) 패치',
      url: testworldUrl(213),
      date: '2026-12-15'
    },
    {
      noticeId: 212,
      title: '클라이언트 1.2.209 패치노트 & 안내',
      url: testworldUrl(212),
      date: '2026-12-14'
    },
    {
      noticeId: 209,
      title: '클라이언트 1.2.209 릴리즈(메카닉 리마스터)',
      url: testworldUrl(209),
      date: '2026-12-12'
    }
  ])
  expect(
    parseTestworldList(row(203, '2쪽 이후 링크', '2026.07.09').replace('/203"', '/203?page=2"'))
  ).toEqual([{ noticeId: 203, title: '2쪽 이후 링크', url: testworldUrl(203), date: '2026-07-09' }])
  expect(testworldUrl(209)).toBe('https://maplestory.nexon.com/testworld/news/all/209')
})

it('본문은 안쪽 div가 있어도 new_board_con 끝까지 읽는다', () => {
  const parsed = parseTestworldDetail(detailHtml)!
  expect(parsed.title).toBe('클라이언트 1.2.209 릴리즈(메카닉 리마스터)')
  expect(parsed.date).toBe('2026-12-12')
  expect(parsed.contents.startsWith('<div class="se-contents">')).toBe(true)
  expect(parsed.contents.endsWith('</div>')).toBe(true)
  expect(parsed.contents).not.toContain('page_move')
  expect(parseTestworldDetail('<html>바뀐 구조</html>')).toBeUndefined()
})

it('목록을 5분 기억하고, 행을 못 읽으면 구조 변경 오류를 낸다', async () => {
  vi.useFakeTimers()
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(listHtml))
    .mockResolvedValueOnce(new Response('<html>바뀐 구조</html>'))
  const service = createTestworldService(request)
  const first = await service.list()
  expect(first).toMatchObject({
    status: 'ok',
    notices: [{ noticeId: 213 }, { noticeId: 212 }, { noticeId: 209 }]
  })
  expect(request).toHaveBeenCalledWith(
    'https://maplestory.nexon.com/Testworld/News/All',
    expect.anything()
  )
  expect(await service.list()).toBe(first)
  expect(await service.list({ refresh: true })).toEqual({
    status: 'error',
    message: '테스트월드 페이지 구조가 바뀌어 읽지 못했습니다.'
  })
})

it('HTTP 실패와 시간 초과를 구분한다', async () => {
  const service = createTestworldService(async () => new Response(null, { status: 503 }))
  expect(await service.list()).toEqual({
    status: 'error',
    message: '테스트월드 소식을 불러오지 못했습니다.'
  })
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
  const slow = createTestworldService(async (_, options) => {
    options?.signal?.throwIfAborted()
    return new Response(listHtml)
  })
  expect(await slow.list()).toEqual({
    status: 'error',
    message: '테스트월드 요청 시간이 초과되었습니다.'
  })
})

it('본문은 이미지 https · 외부 링크 새 창으로 고치고 기억한다', async () => {
  const request = vi.fn(async () => new Response(detailHtml))
  const service = createTestworldService(request)
  const result = await service.detail(209)
  expect(request).toHaveBeenCalledWith(testworldUrl(209), expect.anything())
  expect(result).toMatchObject({
    status: 'ok',
    detail: { noticeId: 209, date: '2026-12-12', url: testworldUrl(209) }
  })
  const html = result.status === 'ok' ? result.detail.contents : ''
  expect(html).toContain('src="https://file.nexon.com/a.png"')
  expect(html).toContain('target="_blank" rel="noopener noreferrer"')
  await service.detail(209)
  expect(request).toHaveBeenCalledTimes(1)
  expect(await service.detail(0)).toMatchObject({ status: 'error' })
})
