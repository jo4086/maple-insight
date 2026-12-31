import { ArrowLeft, ChevronDown, ChevronUp, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { DetailResult, UpdateNotice } from '../../../../shared/news'

/**
 * 공지 본문을 앱 안에서 본다. 본문은 넥슨이 준 외부 HTML이라 스크립트를 막은 iframe(sandbox)에 넣는다.
 * 링크는 main 프로세스에서 새 창(_blank)으로 고쳐 두었고, 새 창은 메인 창의 window open 처리로 기본 브라우저에서 열린다.
 * 목차(#…) 링크가 앱 페이지 주소로 풀리지 않게 base href를 about:srcdoc로 둔다(같은 문서 안 이동).
 * 본문은 흰 바탕 · 검은 글씨를 전제로 쓰여 있어 iframe 안은 밝은 배경으로 둔다.
 * 찾기(Ctrl+F)는 부모가 본문 DOM을 읽어 CSS Highlight로 칠한다. 그래서 allow-same-origin을 주지만,
 * allow-scripts가 없어 본문 스크립트는 여전히 돌지 않는다.
 */
function frameDocument(contents: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><base href="about:srcdoc" target="_blank"><style>
html,body{margin:0;background:#fff;color:#000}body{padding:24px 32px}img{max-width:100%;height:auto}::highlight(find){background:#ffe066;color:#000}::highlight(find-active){background:#ff9632;color:#000}
</style></head><body>${contents}</body></html>`
}

type FrameWindow = Window & { Highlight: typeof Highlight; CSS: typeof CSS }

/** 본문 글자에서 query(대소문자 무시)가 나오는 곳을 Range로 모은다. */
function findRanges(doc: Document, query: string): Range[] {
  const needle = query.toLowerCase()
  if (!needle || !doc.body) return []
  const ranges: Range[] = []
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.nodeValue ?? '').toLowerCase()
    for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
      const range = doc.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + needle.length)
      ranges.push(range)
    }
  }
  return ranges
}

/** 마우스 뒤로가기 버튼(button 3) */
const isBackButton = (event: MouseEvent): boolean => event.button === 3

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

  const frame = useRef<HTMLIFrameElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const [ranges, setRanges] = useState<Range[]>([])
  const [current, setCurrent] = useState(0)
  const [frameReady, setFrameReady] = useState(0)

  const openFind = useCallback(() => {
    setFinding(true)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.select()
    })
  }, [])

  // 검색어가 바뀌면 다시 찾고 첫 번째로 간다
  useEffect(() => {
    const doc = frame.current?.contentDocument
    setRanges(doc && finding ? findRanges(doc, query.trim()) : [])
    setCurrent(0)
  }, [query, finding, frameReady])

  // 찾은 곳을 칠하고 현재 위치를 화면 가운데로 옮긴다
  useEffect(() => {
    const win = frame.current?.contentWindow as FrameWindow | null | undefined
    if (!win?.CSS?.highlights) return
    win.CSS.highlights.delete('find')
    win.CSS.highlights.delete('find-active')
    if (!ranges.length) return
    win.CSS.highlights.set('find', new win.Highlight(...ranges))
    const active = ranges[current]
    win.CSS.highlights.set('find-active', new win.Highlight(active))
    // scrollIntoView는 앱 화면까지 움직이므로 본문(iframe) 안에서만 스크롤한다
    const rect = active.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > win.innerHeight)
      win.scrollBy({ top: rect.top - win.innerHeight / 2 })
  }, [ranges, current])

  const step = useCallback(
    (by: number) => {
      if (ranges.length) setCurrent((value) => (value + by + ranges.length) % ranges.length)
    },
    [ranges.length]
  )

  // Ctrl+F · 마우스 뒤로가기는 앱 화면과 본문(iframe) 양쪽에서 받는다
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        openFind()
      }
    }
    const onMouse = (event: MouseEvent): void => {
      if (!isBackButton(event)) return
      event.preventDefault()
      onBack()
    }
    const doc = frame.current?.contentDocument
    const targets: (Window | Document)[] = doc ? [window, doc] : [window]
    for (const target of targets) {
      target.addEventListener('keydown', onKey as EventListener)
      target.addEventListener('mouseup', onMouse as EventListener)
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener('keydown', onKey as EventListener)
        target.removeEventListener('mouseup', onMouse as EventListener)
      }
    }
  }, [frameReady, onBack, openFind])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-app-border py-3">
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
        <div className="relative mt-3 flex min-h-0 flex-1 flex-col">
          {finding && (
            <div
              role="search"
              // 브라우저 찾기처럼 본문 오른쪽 위에 떠 있어 아래 화면을 밀지 않는다
              className="absolute top-2 right-6 z-10 flex items-center gap-2 rounded-app border border-app-border-strong bg-app-surface px-2 py-1.5 shadow-xl"
            >
              <input
                ref={input}
                aria-label="본문에서 찾기"
                placeholder="본문에서 찾기"
                className="h-8 w-60 rounded-app border border-app-border bg-app-input px-2 text-small"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    step(event.shiftKey ? -1 : 1)
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    setFinding(false)
                  }
                }}
              />
              <span role="status" className="min-w-16 text-small tabular-nums text-app-muted">
                {query.trim()
                  ? ranges.length
                    ? `${current + 1} / ${ranges.length}`
                    : '0 / 0'
                  : ''}
              </span>
              <button
                type="button"
                className="action-icon h-8 w-8"
                aria-label="이전"
                onClick={() => step(-1)}
              >
                <ChevronUp size={15} />
              </button>
              <button
                type="button"
                className="action-icon h-8 w-8"
                aria-label="다음"
                onClick={() => step(1)}
              >
                <ChevronDown size={15} />
              </button>
              <button
                type="button"
                className="action-icon h-8 w-8"
                aria-label="찾기 닫기"
                onClick={() => setFinding(false)}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <iframe
            ref={frame}
            onLoad={() => setFrameReady((value) => value + 1)}
            title={`${notice.title} 본문`}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            srcDoc={frameDocument(result.detail.contents)}
            className="rounded-app min-h-0 w-full flex-1 border border-app-border bg-white"
            style={{ height: 'calc(100vh - 270px)' }}
          />
        </div>
      )}
    </div>
  )
}
