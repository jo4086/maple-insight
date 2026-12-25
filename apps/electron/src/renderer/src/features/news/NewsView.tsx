import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

import type {
  DetailResult,
  UpdateNotice,
  UpdateOptions,
  UpdateResult
} from '../../../../shared/news'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'

import { nextCheckDelay } from './check-schedule'
import { NewsDetail } from './NewsDetail'

type Source = 'live' | 'test'

/** 본섭: 넥슨 Open API 업데이트 공지, 테섭: 테스트월드 소식(공식 홈페이지 HTML, 2026-12-26 추가) */
const SOURCES: Record<
  Source,
  {
    label: string
    official: string
    officialLabel: string
    empty: string
    list: (options?: UpdateOptions) => Promise<UpdateResult>
    detail: (noticeId: number) => Promise<DetailResult>
  }
> = {
  live: {
    label: '본섭',
    official: 'https://maplestory.nexon.com/News/Update',
    officialLabel: '공식 업데이트 페이지',
    empty: '업데이트 공지가 없습니다.',
    list: (options) => window.api.listUpdateNotices(options),
    detail: (noticeId) => window.api.getUpdateNoticeDetail(noticeId)
  },
  test: {
    label: '테섭',
    official: 'https://maplestory.nexon.com/Testworld/News/All',
    officialLabel: '테스트월드 소식',
    empty: '테스트월드 소식이 없습니다.',
    list: (options) => window.api.listTestworldNotices(options),
    detail: (noticeId) => window.api.getTestworldNoticeDetail(noticeId)
  }
}
const TABS = (Object.keys(SOURCES) as Source[]).map((id) => ({ id, label: SOURCES[id].label }))

export function NewsView(): React.JSX.Element {
  const [source, setSource] = useState<Source>('live')
  const [result, setResult] = useState<UpdateResult>()
  const [openFailed, setOpenFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // 앱 안에서 보는 공지(없으면 목록)
  const [selected, setSelected] = useState<UpdateNotice>()
  const current = SOURCES[source]

  useEffect(() => {
    let active = true
    current
      .list({ refresh: attempt > 0 })
      .then((data) => {
        if (active) setResult(data)
      })
      .catch(() => {
        if (active) setResult({ status: 'error', message: '소식을 불러오지 못했습니다.' })
      })
    return () => {
      active = false
    }
  }, [current, attempt])

  // 켜져 있는 동안 주기적으로 다시 확인(목요일 30분, 그 밖 3시간). 실패하면 보던 목록을 그대로 둔다.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let active = true
    const schedule = (): void => {
      timer = setTimeout(() => {
        void current
          .list({ refresh: true })
          .then((data) => {
            if (active && data.status === 'ok') setResult(data)
          })
          .catch(() => {})
          .finally(() => {
            if (active) schedule()
          })
      }, nextCheckDelay())
    }
    schedule()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [current])

  function refresh(): void {
    setResult(undefined)
    setAttempt((value) => value + 1)
  }
  function choose(id: string): void {
    if (id === source) return
    setSource(id as Source)
    setSelected(undefined)
    setResult(undefined)
    setAttempt(0)
  }
  function open(url: string): void {
    setOpenFailed(false)
    void window.api.openOfficialPage(url).catch(() => setOpenFailed(true))
  }
  return (
    <WorkspacePage
      title="업데이트 및 소식"
      tabs={<PageTabs name="소식 구분" tabs={TABS} active={source} onSelect={choose} />}
      meta={
        <span className="flex items-center gap-2">
          <button type="button" className="action-secondary" onClick={() => open(current.official)}>
            {current.officialLabel}
          </button>
          <button
            type="button"
            className="action-icon h-8 w-8"
            aria-label="새로고침"
            disabled={!result}
            onClick={refresh}
          >
            <RefreshCw size={15} />
          </button>
        </span>
      }
    >
      {openFailed && <p role="alert">공식 페이지를 열지 못했습니다.</p>}
      {selected && (
        <NewsDetail
          notice={selected}
          load={current.detail}
          onBack={() => setSelected(undefined)}
          onOpenOfficial={open}
        />
      )}
      <div className="min-h-0 overflow-y-auto" hidden={selected !== undefined}>
        {!result && (
          <p role="status" className="py-4">
            불러오는 중…
          </p>
        )}
        {result?.status === 'no-key' && <p className="py-4">NEXON_API_KEY가 설정되지 않았습니다</p>}
        {result?.status === 'error' && (
          <div role="alert" className="flex items-center gap-3 py-4">
            {result.message}
            <button type="button" className="action-secondary" onClick={refresh}>
              다시 시도
            </button>
          </div>
        )}
        {result?.status === 'ok' &&
          (result.notices.length === 0 ? (
            <p className="py-4">{current.empty}</p>
          ) : (
            <ul>
              {result.notices.map((notice) => (
                <li
                  key={notice.noticeId}
                  className="flex items-center gap-4 border-b border-app-border py-3"
                >
                  <time dateTime={notice.date} className="shrink-0 tabular-nums text-app-muted">
                    {notice.date.slice(0, 10)}
                  </time>
                  <button
                    type="button"
                    className="rounded-app flex-1 text-left hover:underline"
                    onClick={() => setSelected(notice)}
                  >
                    {notice.title}
                  </button>
                  <button
                    type="button"
                    className="action-secondary shrink-0"
                    onClick={() => setSelected(notice)}
                  >
                    보기
                  </button>
                  <button
                    type="button"
                    className="action-secondary shrink-0"
                    onClick={() => open(notice.url)}
                  >
                    공홈에서 보기
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </WorkspacePage>
  )
}
