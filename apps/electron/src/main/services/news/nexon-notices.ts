import type {
  DetailResult,
  UpdateNoticeDetail,
  UpdateOptions,
  UpdateResult
} from '../../../shared/news'

const api = 'https://open.api.nexon.com/maplestory/v1/notice-update'
const failure = { status: 'error', message: '업데이트 공지를 불러오지 못했습니다.' } as const
const timedOut = { status: 'error', message: '공지 요청 시간이 초과되었습니다.' } as const

type Fetched<T> =
  { status: 'ok'; data: T } | { status: 'no-key' } | typeof failure | typeof timedOut

// 키는 main 프로세스에서만 읽고 결과 · 에러 문구에 넣지 않는다.
async function getJson<T>(request: typeof fetch, url: string): Promise<Fetched<T>> {
  const key = process.env.NEXON_API_KEY?.trim()
  if (!key) return { status: 'no-key' }
  const signal = AbortSignal.timeout(10_000)
  try {
    const response = await request(url, {
      headers: { 'x-nxopen-api-key': key },
      redirect: 'error',
      signal
    })
    if (!response.ok) return failure
    return { status: 'ok', data: (await response.json()) as T }
  } catch {
    return signal.aborted ? timedOut : failure
  }
}

const isText = (value: unknown): value is string => typeof value === 'string'
const isDate = (value: unknown): value is string =>
  isText(value) && Number.isFinite(Date.parse(value))

export function createNoticeService(request = fetch) {
  let cached: Extract<UpdateResult, { status: 'ok' }> | undefined

  return async ({ refresh }: UpdateOptions = {}): Promise<UpdateResult> => {
    if (!refresh && cached && Date.now() - cached.fetchedAt < 300_000) return cached
    // 실제 응답 필드는 update_notice(2026-12-25 확인)
    const result = await getJson<{
      update_notice: { notice_id: number; title: string; url: string; date: string }[]
    }>(request, api)
    if (result.status !== 'ok') return result
    try {
      const notices = result.data.update_notice
        .map(({ notice_id: noticeId, title, url, date }) => {
          if (!Number.isSafeInteger(noticeId) || !isText(title) || !isText(url) || !isDate(date))
            throw new Error()
          return { noticeId, title, url, date }
        })
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      cached = { status: 'ok', notices, fetchedAt: Date.now() }
      return cached
    } catch {
      return failure
    }
  }
}

/**
 * 공지 본문(HTML)을 앱 안에서 보기 좋게 고친다.
 * - 이미지 http://file.nexon.com → https(CSP는 https 이미지만 허용)
 * - 외부로 가는 링크는 새 창(target=_blank)으로: 앱 안 iframe에서 다른 사이트로 이동하지 않고 기본 브라우저로 열린다. 목차(#…)는 그대로.
 */
export function prepareContents(html: string): string {
  return html
    .replace(/http:\/\/file\.nexon\.com\//g, 'https://file.nexon.com/')
    .replace(/<a\b([^>]*)>/gi, (tag, attrs: string) =>
      /\bhref\s*=\s*["']?https?:/i.test(attrs)
        ? `<a${attrs.replace(/\s+target\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')} target="_blank" rel="noopener noreferrer">`
        : tag
    )
}

export function createNoticeDetailService(request = fetch) {
  // 공지 본문은 바뀌지 않으므로 최근 10개를 기억한다(본문 하나가 2MB까지 된다).
  const cache = new Map<number, UpdateNoticeDetail>()

  return async (noticeId: number): Promise<DetailResult> => {
    if (!Number.isSafeInteger(noticeId) || noticeId <= 0) return failure
    const hit = cache.get(noticeId)
    if (hit) return { status: 'ok', detail: hit }
    const result = await getJson<{ title: string; url: string; contents: string; date: string }>(
      request,
      `${api}/detail?notice_id=${noticeId}`
    )
    if (result.status !== 'ok') return result
    const { title, url, contents, date } = result.data
    if (!isText(title) || !isText(url) || !isText(contents) || !isDate(date)) return failure
    const detail = { noticeId, title, url, date, contents: prepareContents(contents) }
    cache.set(noticeId, detail)
    if (cache.size > 10) cache.delete(cache.keys().next().value!)
    return { status: 'ok', detail }
  }
}

export type RawNoticeDetail = { title: string; url: string; contents: string; date: string }

/** 공지 본문 원본(HTML 그대로). 패치 보기가 data/notices/<id>.json에 저장해 다시 받지 않는다. */
export async function fetchRawNoticeDetail(
  noticeId: number,
  request: typeof fetch = fetch
): Promise<RawNoticeDetail | null> {
  if (!Number.isSafeInteger(noticeId) || noticeId <= 0) return null
  const result = await getJson<RawNoticeDetail>(request, `${api}/detail?notice_id=${noticeId}`)
  if (result.status !== 'ok') return null
  const { title, url, contents, date } = result.data
  return isText(title) && isText(url) && isText(contents) && isDate(date)
    ? { title, url, contents, date }
    : null
}
