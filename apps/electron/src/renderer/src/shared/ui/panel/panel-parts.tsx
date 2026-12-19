import { ArrowDown, ArrowUp } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { usePanelSplit } from './panel-split'

/*
 * 스킬 패널(정보 보기·비교 보기·링크 스킬)이 함께 쓰는 부품.
 * - ScrollJump: 패널 본문 스크롤 + 맨 위·맨 아래 이동 버튼
 * - CollapsedStrip: 접힌 패널의 세로 줄(펼치기)
 * - PanelSeparator: 표 | 패널 폭 조절 손잡이
 */

/**
 * 스크롤 영역. 맨 위가 가려지면 위쪽 가운데에 위 화살표, 맨 아래가 가려지면 아래쪽 가운데에 아래 화살표 버튼을 띄워
 * 누르면 바로 맨 위·맨 아래로 간다.
 */
export function ScrollJump({ children }: { children: React.ReactNode }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ top: true, bottom: true })
  const measure = useCallback(() => {
    const el = box.current
    if (!el) return
    const top = el.scrollTop <= 1
    const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
    setEdge((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
  }, [])
  useEffect(() => {
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    if (box.current) observer.observe(box.current)
    if (content.current) observer.observe(content.current)
    return () => observer.disconnect()
  }, [measure])
  const jump = (to: 'top' | 'bottom') => {
    const el = box.current
    if (!el) return
    el.scrollTo?.({ top: to === 'top' ? 0 : el.scrollHeight })
    if (!el.scrollTo) el.scrollTop = to === 'top' ? 0 : el.scrollHeight
    measure()
  }
  return (
    <div className="scroll-jump">
      <div ref={box} className="scroll-jump-body" onScroll={measure}>
        <div ref={content}>{children}</div>
      </div>
      {!edge.top && (
        <button
          data-jump-top
          aria-label="맨 위로"
          className="scroll-jump-button top-2"
          onClick={() => jump('top')}
        >
          <ArrowUp aria-hidden size={18} strokeWidth={3} />
        </button>
      )}
      {!edge.bottom && (
        <button
          data-jump-bottom
          aria-label="맨 아래로"
          className="scroll-jump-button bottom-2"
          onClick={() => jump('bottom')}
        >
          <ArrowDown aria-hidden size={18} strokeWidth={3} />
        </button>
      )}
    </div>
  )
}

/** 접힌 패널의 32px 세로 줄. 누르면 펼친다. 글자는 한 자씩 쌓는다(writing-mode는 글꼴에 따라 한글이 눕거나 겹친다). */
export function CollapsedStrip({
  label,
  count,
  onExpand,
  ...rest
}: {
  label: string
  count?: number
  onExpand: () => void
} & Omit<React.ComponentProps<'button'>, 'onClick'>): React.JSX.Element {
  return (
    <button {...rest} className="collapsed-strip" onClick={onExpand}>
      <span aria-hidden>‹</span>
      <span className="collapsed-strip-label">
        {[...label].map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </span>
      {count !== undefined && <span className="collapsed-strip-count">{count}</span>}
    </button>
  )
}

/** 패널 왼쪽 가장자리의 폭 조절 손잡이. 끌기·방향키·두 번 눌러 기본 폭. */
export function PanelSeparator({
  split,
  label
}: {
  split: Pick<ReturnType<typeof usePanelSplit>, 'startDrag' | 'onKeyDown' | 'reset'>
  label: string
}): React.JSX.Element {
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      tabIndex={0}
      className="panel-separator"
      onPointerDown={split.startDrag}
      onKeyDown={split.onKeyDown}
      onDoubleClick={split.reset}
    />
  )
}

/** 옆 패널 틀. 위 줄(PanelBar·BufferTabs)과 ScrollJump 본문을 세로로 놓는다. split을 주면 왼쪽에 폭 손잡이. */
export function SidePanel({
  label,
  split,
  splitLabel,
  children
}: {
  label: string
  split?: Pick<ReturnType<typeof usePanelSplit>, 'startDrag' | 'onKeyDown' | 'reset'>
  splitLabel?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <aside aria-label={label} className="side-panel">
      {split && <PanelSeparator split={split} label={splitLabel ?? label + ' 폭 조절'} />}
      {children}
    </aside>
  )
}

/** 패널 위 고정 줄. 높이는 버퍼 탭 줄과 같다. title은 왼쪽, action(닫기·접기)은 오른쪽 끝. */
export function PanelBar({
  title,
  action,
  onAction,
  ...rest
}: {
  title?: React.ReactNode
  action?: string
  onAction?: () => void
} & Omit<React.ComponentProps<'div'>, 'title'>): React.JSX.Element {
  return (
    <div {...rest} className="panel-bar">
      {title && <span className="panel-bar-title">{title}</span>}
      {action && (
        <button className="panel-bar-action" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  )
}
