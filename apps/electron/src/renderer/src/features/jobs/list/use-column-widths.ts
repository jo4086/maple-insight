import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Horizontal padding of a cell (px-2) on both sides. */
const CELL_PADDING = 16
/** Room for the divider so it never covers a header label. */
const HANDLE_ROOM = 8
/** Sub-pixel text widths round up; a 0.1px overflow would already show an ellipsis. */
const ROUNDING_ROOM = 2

const fit = (element: HTMLElement) =>
  Math.ceil(element.getBoundingClientRect().width) + ROUNDING_ROOM

type Overrides = (number | null)[]

function readStored(key: string, count: number): Overrides {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      Array.isArray(stored) &&
      stored.length === count &&
      stored.every((value) => value === null || (Number.isFinite(value) && value > 0))
    ) {
      return stored as Overrides
    }
  } catch {
    // A corrupt entry falls back to content widths.
  }
  return Array<null>(count).fill(null)
}

/**
 * Column widths for a table that always fills its container.
 *
 * - Defaults fit each column's content (`[data-cell-content]`) without cutting it.
 * - The `flexIndex` column takes whatever width is left.
 * - No column gets narrower than its header label (`[data-column-label]`).
 * - Dragging a divider moves it with the pointer: left of the flex column the flex column
 *   absorbs the change; at or right of it the two neighbouring columns trade width.
 */
export function useFillColumnWidths(options: {
  storageKey: string
  count: number
  flexIndex: number
  /** Width of leading cells that are not resizable (the checkbox column). */
  leadingWidth: number
  /** Re-measure when the rendered rows change. */
  measureKey: unknown
}) {
  const { storageKey, count, flexIndex, leadingWidth, measureKey } = options
  const containerRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const [overrides, setOverrides] = useState(() => readStored(storageKey, count))
  const [natural, setNatural] = useState<number[]>(() => Array(count).fill(0))
  const [mins, setMins] = useState<number[]>(() => Array(count).fill(0))
  const [containerWidth, setContainerWidth] = useState(0)

  const measure = useCallback(() => {
    const table = tableRef.current
    if (!table) return
    const headers = [...table.querySelectorAll<HTMLElement>('thead [data-column-label]')]
    const nextMins = headers.map((label) => fit(label) + CELL_PADDING + HANDLE_ROOM)
    const measured = [...nextMins]
    table.querySelectorAll<HTMLElement>('tbody [data-cell-content]').forEach((content) => {
      const index = Number(content.dataset.cellContent)
      measured[index] = Math.max(measured[index], fit(content) + CELL_PADDING)
    })
    setMins(nextMins)
    // Grow-only, so filtering the list does not make the columns jump around.
    setNatural((previous) => measured.map((width, index) => Math.max(width, previous[index] ?? 0)))
  }, [])

  useLayoutEffect(measure, [measure, measureKey])
  // Text measured with a fallback font is narrower than with the web font.
  useEffect(() => {
    void document.fonts?.ready.then(measure)
  }, [measure])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(() => setContainerWidth(container.clientWidth))
    observer.observe(container)
    setContainerWidth(container.clientWidth)
    return () => observer.disconnect()
  }, [])

  const fixedWidth = (index: number) => Math.max(mins[index], overrides[index] ?? natural[index])
  const widths = Array.from({ length: count }, (_, index) => fixedWidth(index))
  const others = widths.reduce((sum, width, index) => (index === flexIndex ? sum : sum + width), 0)
  widths[flexIndex] = Math.max(mins[flexIndex], containerWidth - leadingWidth - others)
  const tableWidth = leadingWidth + widths.reduce((sum, width) => sum + width, 0)

  const save = useCallback(
    (next: Overrides) => {
      next[flexIndex] = null
      localStorage.setItem(storageKey, JSON.stringify(next))
      setOverrides(next)
    },
    [flexIndex, storageKey]
  )

  /** Snapshot taken when a drag starts; `resize` applies the total pointer movement to it. */
  const dragStart = useRef<number[]>(widths)
  const beginResize = () => {
    dragStart.current = [...widths]
  }
  const resize = (index: number, delta: number) => {
    const start = dragStart.current
    const next = [...overrides]
    const flexRoom = start[flexIndex] - mins[flexIndex]
    const clamp = (value: number, low: number, high: number) =>
      Math.round(Math.min(Math.max(value, low), Math.max(low, high)))
    if (index < flexIndex) {
      next[index] = clamp(start[index] + delta, mins[index], start[index] + flexRoom)
    } else if (index === flexIndex) {
      const right = index + 1
      next[right] = clamp(start[right] - delta, mins[right], start[right] + flexRoom)
    } else {
      const right = index + 1
      const total = start[index] + start[right]
      next[index] = clamp(start[index] + delta, mins[index], total - mins[right])
      next[right] = total - next[index]
    }
    save(next)
  }
  const reset = (index: number) => {
    const next = [...overrides]
    next[index] = null
    if (index >= flexIndex && index + 1 < count) next[index + 1] = null
    save(next)
  }
  /** The last column has no divider: its right edge is the table edge. */
  const resizable = (index: number) => index < count - 1

  return { containerRef, tableRef, widths, tableWidth, beginResize, resize, reset, resizable }
}
