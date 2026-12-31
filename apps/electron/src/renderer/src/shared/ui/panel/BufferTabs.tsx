import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

const STEP = 160

export type BufferTab = { id: string; label: React.ReactNode }

/**
 * 패널 위 버퍼 탭 줄(비교 보기·링크 스킬 등). 넘치면 ◀ ▶와 가려진 탭 수(+N)를 보이고,
 * 선택 탭을 보이는 곳으로 옮긴다. 휠로 가로 스크롤, 가운데 클릭으로 닫기. 오른쪽 끝에 actions(접기 등, `panel-bar-action` 버튼).
 */
export function BufferTabs({
  name,
  tabs,
  active,
  onActivate,
  onClose,
  actions,
  mono = false,
  className = ''
}: {
  /** 탭 줄 이름(접근성). 예: 「비교 탭」 → 「앞 비교 탭」「뒤 비교 탭」 */
  name: string
  tabs: BufferTab[]
  active?: string
  onActivate: (id: string) => void
  onClose: (id: string) => void
  actions?: React.ReactNode
  /** skillID 탭처럼 고정폭 글꼴 */
  mono?: boolean
  className?: string
}): React.JSX.Element {
  const strip = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState({ left: 0, right: 0 })
  const measure = useCallback(() => {
    const el = strip.current
    if (!el) return
    const items = [...el.querySelectorAll<HTMLElement>('[role="tab"]')]
    const view = { from: el.scrollLeft, to: el.scrollLeft + el.clientWidth }
    const left = items.filter((t) => t.offsetLeft + t.offsetWidth <= view.from + 1).length
    const right = items.filter((t) => t.offsetLeft >= view.to - 1).length
    setHidden((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])
  const ids = tabs.map((t) => t.id).join(',')
  useEffect(() => {
    const el = strip.current
    el?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest'
    })
    measure()
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, ids, active])
  const scroll = (dx: number) => strip.current?.scrollBy?.({ left: dx, behavior: 'smooth' })
  const base = name.replace(/ 탭$/, '')
  return (
    <div className={'buffer-tabs ' + className}>
      <button
        aria-label={'앞 ' + name}
        disabled={!hidden.left}
        className="buffer-tabs-arrow"
        onClick={() => scroll(-STEP)}
      >
        ◀
      </button>
      {hidden.left > 0 && (
        <span data-tabs-more-left className="buffer-tabs-more">
          +{hidden.left}
        </span>
      )}
      <div
        ref={strip}
        role="tablist"
        aria-label={name}
        className="buffer-tabs-strip"
        onScroll={measure}
        onWheel={(e) => {
          if (e.deltaY && strip.current) strip.current.scrollLeft += e.deltaY
        }}
      >
        {tabs.map(({ id, label }) => (
          <div
            key={id}
            role="tab"
            tabIndex={0}
            aria-selected={active === id}
            className={'buffer-tab' + (mono ? ' font-mono' : '')}
            onClick={() => onActivate(id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onActivate(id)
            }}
            onAuxClick={(e) => {
              if (e.button === 1) onClose(id)
            }}
          >
            {label}
            <button
              aria-label={id + ' ' + base + ' 닫기'}
              className="buffer-tab-close"
              onClick={(e) => {
                e.stopPropagation()
                onClose(id)
              }}
            >
              <X aria-hidden="true" size={14} strokeWidth={2.25} />
            </button>
          </div>
        ))}
      </div>
      {hidden.right > 0 && (
        <span data-tabs-more className="buffer-tabs-more">
          +{hidden.right}
        </span>
      )}
      <button
        aria-label={'뒤 ' + name}
        disabled={!hidden.right}
        className="buffer-tabs-arrow"
        onClick={() => scroll(STEP)}
      >
        ▶
      </button>
      {actions}
    </div>
  )
}
