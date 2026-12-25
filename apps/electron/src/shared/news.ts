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
