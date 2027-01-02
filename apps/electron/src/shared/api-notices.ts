/**
 * 넥슨 Open API 공지사항(메이플스토리 분류) 감시(사용자 요청 2027-01-02).
 * 공지 페이지는 화면에서 JSON(/api/board/notice/threads/)을 불러 그린다. 메이플스토리 분류는 headlineId 2764.
 */
export const MAPLE_NOTICE_HEADLINE = '2764'
export const apiNoticeListUrl =
  'https://openapi.nexon.com/api/board/notice/threads/?paginationType=PAGING&headlineId=' +
  MAPLE_NOTICE_HEADLINE +
  '&pageSize=20&blockSize=10&pageNo=1&directionType=DEFAULT&blockStartKey=253402300799%2C9223372036854775807&blockStartNo=1&locale=ko'
export const apiNoticeBoardUrl =
  'https://openapi.nexon.com/ko/support/notice/?paginationType=PAGING&headlineId=' +
  MAPLE_NOTICE_HEADLINE +
  '&pageSize=10&blockSize=10&pageNo=1&directionType=DEFAULT&blockStartKey=253402300799%2C9223372036854775807&blockStartNo=1'
export const apiNoticePageUrl = (id: string) => `https://openapi.nexon.com/ko/support/notice/${id}/`

export type ApiNotice = {
  id: string
  title: string
  tags: string[]
  /** 작성 시각(ISO) */
  createdAt: string
  /** 본문 수정 시각(ISO). 작성 뒤 고친 적 없으면 작성 시각과 같다 */
  modifiedAt: string
}

export type ApiNoticeCheckResult =
  | {
      status: 'ok'
      /** 처음 실행: 지금 목록을 기준으로만 저장(새 공지로 알리지 않음) */
      baseline: boolean
      checkedAt: string
      notices: ApiNotice[]
      /** 지난 확인 뒤 새로 올라온 공지 id */
      fresh: string[]
    }
  | { status: 'error'; message: string }

const iso = (seconds: unknown) =>
  typeof seconds === 'number' && Number.isFinite(seconds)
    ? new Date(seconds * 1000).toISOString()
    : null

/** 공지 목록 JSON → 메이플스토리 분류 공지(삭제 · 비공개 제외). 형식이 다르면 오류 */
export function parseApiNotices(json: unknown): ApiNotice[] {
  const threads = (json as { threads?: unknown })?.threads
  if (!Array.isArray(threads)) throw new Error('공지 목록 형식이 바뀌었습니다.')
  return threads.flatMap((t: Record<string, unknown>) => {
    const created = iso(t.createDate)
    if (
      typeof t.threadId !== 'string' ||
      !/^\d+$/.test(t.threadId) ||
      typeof t.title !== 'string' ||
      !created ||
      t.isDelete === true ||
      t.release === 'OFF' ||
      String(t.headlineId) !== MAPLE_NOTICE_HEADLINE
    )
      return []
    return [
      {
        id: t.threadId,
        title: t.title,
        tags: Array.isArray(t.tags) ? t.tags.filter((x): x is string => typeof x === 'string') : [],
        createdAt: created,
        modifiedAt: iso(t.threadModifyDate) ?? created
      }
    ]
  })
}
