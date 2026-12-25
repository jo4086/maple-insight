import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { UpdateNotice, UpdateResult } from '../../../../shared/news'
import { WorkspacePage } from '../../shared/ui/page'

import { NewsDetail } from './NewsDetail'

const officialUpdates = 'https://maplestory.nexon.com/News/Update'

export function NewsView(): React.JSX.Element {
  const [result, setResult] = useState<UpdateResult>()
  const [openFailed, setOpenFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // 앱 안에서 보는 공지(없으면 목록)
  const [selected, setSelected] = useState<UpdateNotice>()
  useEffect(() => {
    let active = true
    window.api
      .listUpdateNotices({ refresh: attempt > 0 })
      .then((data) => {
        if (active) setResult(data)
      })
      .catch(() => {
        if (active) setResult({ status: 'error', message: '업데이트 공지를 불러오지 못했습니다.' })
      })
    return () => {
      active = false
    }
  }, [attempt])

  function refresh(): void {
    setResult(undefined)
    setAttempt((value) => value + 1)
  }
  function open(url: string): void {
    setOpenFailed(false)
    void window.api.openOfficialPage(url).catch(() => setOpenFailed(true))
  }
  return (
    <WorkspacePage
      title="업데이트 및 소식"
      meta={
        <span className="flex items-center gap-2">
          <button type="button" className="action-secondary" onClick={() => open(officialUpdates)}>
            공식 업데이트 페이지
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
        <NewsDetail notice={selected} onBack={() => setSelected(undefined)} onOpenOfficial={open} />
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
            <p className="py-4">업데이트 공지가 없습니다.</p>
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
