export interface UpdateNotice {
  noticeId: number
  title: string
  url: string
  date: string
}

export type UpdateOptions = { refresh?: boolean }
export type UpdateResult =
  | { status: 'ok'; notices: UpdateNotice[]; fetchedAt: number }
  | { status: 'no-key' }
  | { status: 'error'; message: string }

export interface UpdateNoticeDetail extends UpdateNotice {
  /** 공지 본문 HTML(이미지 https, 외부 링크 새 창으로 고친 것) */
  contents: string
}
export type DetailResult =
  | { status: 'ok'; detail: UpdateNoticeDetail }
  | { status: 'no-key' }
  | { status: 'error'; message: string }

/** 새로 기록한 패치(REQ005 클라이언트 패치 기록) */
export interface DetectedRelease {
  server: 'kms' | 'kmst'
  version: string
  minor: number
  releasedOn: string | null
  pairedVersion: string | null
}
export type ReleaseCheckResult =
  { status: 'ok'; added: DetectedRelease[] } | { status: 'error'; message: string }
