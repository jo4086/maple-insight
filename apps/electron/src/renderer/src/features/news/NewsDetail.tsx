import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { DetailResult, UpdateNotice } from '../../../../shared/news'

/**
 * 공지 본문을 앱 안에서 본다. 본문은 넥슨이 준 외부 HTML이라 스크립트를 막은 iframe(sandbox)에 넣는다.
 * 링크는 main 프로세스에서 새 창(_blank)으로 고쳐 두었고, 새 창은 메인 창의 window open 처리로 기본 브라우저에서 열린다.
 * 목차(#…) 링크가 앱 페이지 주소로 풀리지 않게 base href를 about:srcdoc로 둔다(같은 문서 안 이동).
 * 본문은 흰 바탕 · 검은 글씨를 전제로 쓰여 있어 iframe 안은 밝은 배경으로 둔다.
 */
function frameDocument(contents: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><base href="about:srcdoc" target="_blank"><style>
html,body{margin:0;background:#fff;color:#000}body{padding:24px 32px}img{max-width:100%;height:auto}
</style></head><body>${contents}</body></html>`
}

export function NewsDetail({
  notice,
  load,
  onBack,
  onOpenOfficial
}: {
  notice: UpdateNotice
  /** 본문 불러오기(본섭: 상세 API, 테섭: 테스트월드 페이지) */
  load: (noticeId: number) => Promise<DetailResult>
  onBack: () => void
  onOpenOfficial: (url: string) => void
}): React.JSX.Element {
  const [result, setResult] = useState<DetailResult>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    load(notice.noticeId)
      .then((data) => {
        if (active) setResult(data)
      })
      .catch(() => {
        if (active) setResult({ status: 'error', message: '공지 본문을 불러오지 못했습니다.' })
      })
    return () => {
      active = false
    }
  }, [notice.noticeId, load, attempt])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-app-border pb-3">
        <button type="button" className="action-secondary flex items-center gap-1" onClick={onBack}>
          <ArrowLeft size={14} />
          목록
        </button>
        <time dateTime={notice.date} className="shrink-0 tabular-nums text-app-muted">
          {notice.date.slice(0, 10)}
        </time>
        <h3 className="min-w-0 flex-1 truncate">{notice.title}</h3>
        <button
          type="button"
          className="action-secondary shrink-0"
          onClick={() => onOpenOfficial(notice.url)}
        >
          공홈에서 보기
        </button>
      </div>
      {!result && (
        <p role="status" className="py-4">
          본문을 불러오는 중…
        </p>
      )}
      {result?.status === 'no-key' && <p className="py-4">NEXON_API_KEY가 설정되지 않았습니다</p>}
      {result?.status === 'error' && (
        <div role="alert" className="flex items-center gap-3 py-4">
          {result.message}
          <button
            type="button"
            className="action-secondary"
            onClick={() => {
              setResult(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            다시 시도
          </button>
        </div>
      )}
      {result?.status === 'ok' && (
        <iframe
          title={`${notice.title} 본문`}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={frameDocument(result.detail.contents)}
          className="rounded-app mt-3 min-h-0 w-full flex-1 border border-app-border bg-white"
          style={{ height: 'calc(100vh - 270px)' }}
        />
      )}
    </div>
  )
}
