import type { DetailResult, UpdateNotice, UpdateOptions, UpdateResult } from '../../../shared/news'

import { prepareContents } from './nexon-notices'

/**
 * 테스트월드 소식(테섭에는 Open API가 없다): 공식 홈페이지 HTML을 읽는다(2026-12-26 구조 확인).
 * - 목록 `/Testworld/News/All`: `<a href="/testworld/news/all/<번호>[?page=n]"> … <span>제목</span> … <dd>2026.12.15</dd>`
 * - 본문 `/testworld/news/all/<번호>`: `<p class="qs_title">…<span>제목</span>`, `<div class="new_board_con">본문</div>`(본섭 상세 API와 같은 형식)
 * 페이지 구조가 바뀌면 읽기가 깨진다: 행을 하나도 못 읽으면 조용히 빈 목록을 내지 않고 오류로 알린다.
 */
const site = 'https://maplestory.nexon.com'
const failure = { status: 'error', message: '테스트월드 소식을 불러오지 못했습니다.' } as const
const broken = {
  status: 'error',
  message: '테스트월드 페이지 구조가 바뀌어 읽지 못했습니다.'
} as const
const timedOut = { status: 'error', message: '테스트월드 요청 시간이 초과되었습니다.' } as const

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}
function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|\w+);/g, (m, e: string) =>
      e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e] ?? m)
    )
    .replace(/\s+/g, ' ')
    .trim()
}

/** 「2026.12.15」 → 「2026-12-15」 */
const isoDate = (d: string) => d.replace(/\./g, '-')
export const testworldUrl = (id: number) => `${site}/testworld/news/all/${id}`

/** 목록 HTML → 공지(번호 · 제목 · 날짜). 제목 앞 「수정」 표시(<em class="modify_common">)는 뗀다. */
export function parseTestworldList(html: string): UpdateNotice[] {
  const rows: UpdateNotice[] = []
  for (const m of html.matchAll(
    /<a href="\/testworld\/news\/\w+\/(\d+)(?:\?[^"]*)?">[\s\S]*?<span>([\s\S]*?)<\/span>[\s\S]*?<dd>(\d{4}\.\d{2}\.\d{2})<\/dd>/gi
  )) {
    const noticeId = Number(m[1])
    const title = text(m[2].replace(/<em class="modify_common"[^>]*>[\s\S]*?<\/em>/gi, ''))
    if (Number.isSafeInteger(noticeId) && title)
      rows.push({ noticeId, title, url: testworldUrl(noticeId), date: isoDate(m[3]) })
  }
  return rows
}

/** 같은 깊이의 닫는 </div>까지(본문 안에도 div가 많다) */
function divBlock(html: string, start: number): string | undefined {
  let depth = 0
  const re = /<(\/?)div\b[^>]*>/gi
  re.lastIndex = start
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1
    if (depth === 0) return html.slice(start, m.index + m[0].length)
  }
  return undefined
}

/** 본문 HTML → 제목 · 날짜 · 본문(new_board_con 안쪽) */
export function parseTestworldDetail(
  html: string
): { title: string; date: string; contents: string } | undefined {
  const title = /<p class="qs_title"[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span>/i.exec(html)?.[1]
  const date = /alt="작성 시간"\s*\/?>\s*(\d{4}\.\d{2}\.\d{2})/i.exec(html)?.[1]
  const start = html.search(/<div class="new_board_con">/i)
  const block = start >= 0 ? divBlock(html, start) : undefined
  if (!title || !date || !block) return undefined
  const inner = block.replace(/^<div[^>]*>/i, '').replace(/<\/div>$/i, '')
  return { title: text(title), date: isoDate(date), contents: inner }
}

async function getPage(
  request: typeof fetch,
  url: string
): Promise<string | typeof failure | typeof timedOut> {
  const signal = AbortSignal.timeout(10_000)
  try {
    const response = await request(url, { signal })
    if (!response.ok) return failure
    return await response.text()
  } catch {
    return signal.aborted ? timedOut : failure
  }
}

export function createTestworldService(request = fetch) {
  let cached: Extract<UpdateResult, { status: 'ok' }> | undefined
  const details = new Map<number, Extract<DetailResult, { status: 'ok' }>['detail']>()

  async function list({ refresh }: UpdateOptions = {}): Promise<UpdateResult> {
    if (!refresh && cached && Date.now() - cached.fetchedAt < 300_000) return cached
    const html = await getPage(request, `${site}/Testworld/News/All`)
    if (typeof html !== 'string') return html
    const notices = parseTestworldList(html)
    if (!notices.length) return broken
    cached = { status: 'ok', notices, fetchedAt: Date.now() }
    return cached
  }

  async function detail(noticeId: number): Promise<DetailResult> {
    if (!Number.isSafeInteger(noticeId) || noticeId <= 0) return failure
    const hit = details.get(noticeId)
    if (hit) return { status: 'ok', detail: hit }
    const html = await getPage(request, testworldUrl(noticeId))
    if (typeof html !== 'string') return html
    const parsed = parseTestworldDetail(html)
    if (!parsed) return broken
    const value = {
      noticeId,
      url: testworldUrl(noticeId),
      title: parsed.title,
      date: parsed.date,
      contents: prepareContents(parsed.contents)
    }
    details.set(noticeId, value)
    if (details.size > 10) details.delete(details.keys().next().value!)
    return { status: 'ok', detail: value }
  }

  return { list, detail }
}
