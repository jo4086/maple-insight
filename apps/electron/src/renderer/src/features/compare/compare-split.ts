import { createContext, useCallback, useContext, useRef, useState } from 'react'

const STORAGE_KEY = 'maple-insight-compare-body-width'
export const DEFAULT_BODY_WIDTH = 820
export const MIN_BODY_WIDTH = 460
export const MIN_CONTEXT_WIDTH = 280
const FILTER_WIDTH = 290
const KEY_STEP = 40

export function clampBodyWidth(
  width: number,
  gridWidth?: number,
  filterWidth = FILTER_WIDTH
): number {
  const max = gridWidth ? gridWidth - filterWidth - MIN_CONTEXT_WIDTH : Infinity
  return Math.round(Math.max(MIN_BODY_WIDTH, Math.min(width, Math.max(MIN_BODY_WIDTH, max))))
}

function readStoredWidth(storageKey: string): number {
  if (typeof localStorage === 'undefined') return DEFAULT_BODY_WIDTH
  const stored = Number(localStorage.getItem(storageKey))
  return Number.isFinite(stored) && stored > 0 ? clampBodyWidth(stored) : DEFAULT_BODY_WIDTH
}

type Split = {
  width: number
  startDrag: (event: React.PointerEvent<HTMLElement>) => void
  onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void
  reset: () => void
}

export const CompareSplitContext = createContext<Split | null>(null)
export const useCompareSplitHandle = (): Split | null => useContext(CompareSplitContext)

/** 본문 폭(px)을 기억한다. 남는 폭은 관련 정보 열이 가져간다. */
export function useCompareSplit(
  storageKey = STORAGE_KEY,
  filterWidth = FILTER_WIDTH
): Split & { gridRef: React.RefObject<HTMLDivElement | null> } {
  const gridRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => readStoredWidth(storageKey))
  const bodyIndex = filterWidth ? 1 : 0

  const commit = useCallback(
    (next: number) => {
      const clamped = clampBodyWidth(next, gridRef.current?.clientWidth, filterWidth)
      setWidth(clamped)
      if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, String(clamped))
      return clamped
    },
    [storageKey, filterWidth]
  )

  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const body = gridRef.current?.children[bodyIndex] as HTMLElement | undefined
      if (!body || event.button !== 0) return
      event.preventDefault()
      const startX = event.clientX
      const startWidth = body.getBoundingClientRect().width
      const handle = event.currentTarget
      handle.setPointerCapture(event.pointerId)
      const move = (moveEvent: PointerEvent): void => {
        commit(startWidth + moveEvent.clientX - startX)
      }
      const end = (): void => {
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
      }
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', end)
      handle.addEventListener('pointercancel', end)
    },
    [commit, bodyIndex]
  )

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const body = gridRef.current?.children[bodyIndex] as HTMLElement | undefined
      const current = body?.getBoundingClientRect().width || width
      commit(current + (event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP))
    },
    [commit, width, bodyIndex]
  )

  const reset = useCallback(() => commit(DEFAULT_BODY_WIDTH), [commit])

  return { gridRef, width, startDrag, onKeyDown, reset }
}
