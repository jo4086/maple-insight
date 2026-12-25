import type { UpdateOptions, UpdateResult } from '../../../shared/news'

const failure: UpdateResult = { status: 'error', message: '업데이트 공지를 불러오지 못했습니다.' }

export function createNoticeService(request = fetch) {
  let cached: Extract<UpdateResult, { status: 'ok' }> | undefined

  return async ({ refresh }: UpdateOptions = {}): Promise<UpdateResult> => {
    const key = process.env.NEXON_API_KEY?.trim()
    if (!key) return { status: 'no-key' }
    if (!refresh && cached && Date.now() - cached.fetchedAt < 300_000) return cached

    const signal = AbortSignal.timeout(10_000)
    try {
      const response = await request('https://open.api.nexon.com/maplestory/v1/notice-update', {
        headers: { 'x-nxopen-api-key': key },
        redirect: 'error',
        signal
      })
      if (!response.ok) return failure
      // 실제 응답 필드는 update_notice(2026-12-25 확인)
      const { update_notice: notice } = (await response.json()) as {
        update_notice: { notice_id: number; title: string; url: string; date: string }[]
      }
      const notices = notice
        .map(({ notice_id: noticeId, title, url, date }) => {
          if (
            !Number.isSafeInteger(noticeId) ||
            typeof title !== 'string' ||
            typeof url !== 'string' ||
            typeof date !== 'string' ||
            !Number.isFinite(Date.parse(date))
          )
            throw new Error()
          return { noticeId, title, url, date }
        })
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      cached = { status: 'ok', notices, fetchedAt: Date.now() }
      return cached
    } catch {
      return signal.aborted
        ? { status: 'error', message: '공지 요청 시간이 초과되었습니다.' }
        : failure
    }
  }
}
