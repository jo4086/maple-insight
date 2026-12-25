import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createNoticeDetailService, createNoticeService, prepareContents } from './nexon-notices'

const url = 'https://maplestory.nexon.com/News/Update/1'
const older = { notice_id: 1, title: '이전', url, date: '2026-12-01' }
const newer = { notice_id: 2, title: '최신', url: url + '2', date: '2026-12-02' }

beforeEach(() => {
  vi.stubEnv('NEXON_API_KEY', 'fake-key')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('변환 후 최신순으로 정렬하고 5분 만료와 강제 갱신을 구분한다', async () => {
  vi.useFakeTimers()
  const request = vi.fn(async () => Response.json({ update_notice: [older, newer] }))
  const list = createNoticeService(request)
  const first = await list()
  expect(first).toEqual({
    status: 'ok',
    fetchedAt: Date.now(),
    notices: [
      { noticeId: 2, title: newer.title, url: newer.url, date: newer.date },
      { noticeId: 1, title: older.title, url, date: older.date }
    ]
  })
  expect(request).toHaveBeenCalledWith(
    'https://open.api.nexon.com/maplestory/v1/notice-update',
    expect.objectContaining({ headers: { 'x-nxopen-api-key': 'fake-key' }, redirect: 'error' })
  )
  vi.advanceTimersByTime(299999)
  expect(await list()).toBe(first)
  expect(request).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1)
  await list()
  expect(request).toHaveBeenCalledTimes(2)
  await list({ refresh: true })
  expect(request).toHaveBeenCalledTimes(3)
})
it('키가 없으면 요청하지 않는다', async () => {
  vi.stubEnv('NEXON_API_KEY', '')
  const request = vi.fn()
  expect(await createNoticeService(request)()).toEqual({ status: 'no-key' })
  expect(request).not.toHaveBeenCalled()
})
it('HTTP와 네트워크 실패를 캐시하거나 원문을 전달하지 않는다', async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockRejectedValueOnce(new Error('private'))
    .mockResolvedValueOnce(Response.json({ update_notice: [] }))
  const list = createNoticeService(request)
  const failure = { status: 'error', message: '업데이트 공지를 불러오지 못했습니다.' }
  expect(await list()).toEqual(failure)
  expect(await list()).toEqual(failure)
  expect(await list()).toMatchObject({ status: 'ok', notices: [] })
})
it('10초 제한 신호를 요청에 전달하고 시간 초과를 알린다', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
  const list = createNoticeService(async (_, options) => {
    options?.signal?.throwIfAborted()
    return Response.json({ update_notice: [] })
  })
  expect(await list()).toEqual({ status: 'error', message: '공지 요청 시간이 초과되었습니다.' })
  expect(timeout).toHaveBeenCalledWith(10000)
})
it('본문을 받아 이미지 https · 외부 링크 새 창으로 고치고 기억한다', async () => {
  const contents =
    '<img src="http://file.nexon.com/a.png"><a href="#toc_1" target="_self">목차</a>' +
    '<a target="_self" href="https://maplestory.nexon.com/x">외부</a>'
  const request = vi.fn(async () =>
    Response.json({ title: '제목', url, contents, date: '2026-12-17T09:00+09:00' })
  )
  const get = createNoticeDetailService(request)
  const result = await get(819)
  expect(request).toHaveBeenCalledWith(
    'https://open.api.nexon.com/maplestory/v1/notice-update/detail?notice_id=819',
    expect.objectContaining({ headers: { 'x-nxopen-api-key': 'fake-key' } })
  )
  expect(result).toMatchObject({ status: 'ok', detail: { noticeId: 819, title: '제목' } })
  const html = result.status === 'ok' ? result.detail.contents : ''
  expect(html).toContain('src="https://file.nexon.com/a.png"')
  expect(html).toContain('<a href="#toc_1" target="_self">')
  expect(html).toContain(
    '<a href="https://maplestory.nexon.com/x" target="_blank" rel="noopener noreferrer">'
  )
  await get(819)
  expect(request).toHaveBeenCalledTimes(1)
})
it('본문 요청은 잘못된 번호 · 키 없음 · 실패를 구분한다', async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 400 }))
  const get = createNoticeDetailService(request)
  expect(await get(-1)).toMatchObject({ status: 'error' })
  expect(await get(1.5)).toMatchObject({ status: 'error' })
  expect(request).not.toHaveBeenCalled()
  expect(await get(5)).toEqual({ status: 'error', message: '업데이트 공지를 불러오지 못했습니다.' })
  vi.stubEnv('NEXON_API_KEY', '')
  expect(await get(5)).toEqual({ status: 'no-key' })
})
it('prepareContents는 http 링크도 새 창으로 바꾼다', () => {
  expect(prepareContents('<a href="http://example.com">x</a>')).toBe(
    '<a href="http://example.com" target="_blank" rel="noopener noreferrer">x</a>'
  )
})
