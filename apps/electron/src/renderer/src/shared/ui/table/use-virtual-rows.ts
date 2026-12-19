import { useLayoutEffect, useState } from 'react'

/** 스크롤 영역 높이를 아직 모를 때(첫 렌더, jsdom) 그리는 행 수 */
const FIRST_ROWS = 60

/**
 * 행 높이가 일정한 큰 표의 가상화. 데이터는 전부 갖고 있고, 스크롤 영역에 보이는 행(+위아래 여유)만 그린다.
 * 그리지 않은 행 자리는 `VirtualPad`로 위아래 높이만 채워 스크롤바 길이를 유지한다.
 * 행 높이는 그려진 첫 행을 재서 맞춘다. 스타일: styles/components/data-table.css `[data-virtual-pad]`
 */
export function useVirtualRows<T>(
  rows: readonly T[],
  { overscan = 12, estimate = 45 }: { overscan?: number; estimate?: number } = {}
) {
  const [element, scrollRef] = useState<HTMLElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [height, setHeight] = useState(0)
  const [rowHeight, setRowHeight] = useState(estimate)

  useLayoutEffect(() => {
    if (!element) return
    const measure = () => {
      setHeight(element.clientHeight)
      setScrollTop(element.scrollTop)
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    return () => {
      element.removeEventListener('scroll', measure)
      observer?.disconnect()
    }
  }, [element])

  useLayoutEffect(() => {
    const row = element?.querySelector<HTMLElement>('tbody > tr:not([data-virtual-pad])')
    const measured = row?.getBoundingClientRect().height
    if (measured && Math.abs(measured - rowHeight) > 0.5) setRowHeight(measured)
  }, [element, rowHeight, rows])

  const span = height ? Math.ceil(height / rowHeight) + overscan * 2 : FIRST_ROWS
  const start = Math.max(
    0,
    Math.min(Math.floor(scrollTop / rowHeight) - overscan, rows.length - span)
  )
  const end = Math.min(rows.length, start + span)
  return {
    /** 스크롤되는 요소에 붙인다 */
    scrollRef,
    items: rows.slice(start, end),
    padTop: start * rowHeight,
    padBottom: (rows.length - end) * rowHeight
  }
}
