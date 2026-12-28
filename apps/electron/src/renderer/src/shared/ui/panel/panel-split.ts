import { useCallback, useRef, useState } from 'react'

const STORAGE_KEY = 'maple-insight-skill-groups-panel-width'
export const DEFAULT_PANEL_WIDTH = 560
export const MIN_PANEL_WIDTH = 280
export const MIN_TABLE_WIDTH = 480
/** 접힌 비교 띠 폭(px). */
export const STRIP_WIDTH = 32
const KEY_STEP = 40

/** 패널 영역 모양: 정보 보기만, 비교 펼침(같은 폭 두 칸), 비교 접힘(한 칸 + 띠). */
export type PanelLayout = 'single' | 'expanded' | 'collapsed'
const columns = (layout: PanelLayout): number => (layout === 'expanded' ? 2 : 1)
const extra = (layout: PanelLayout): number => (layout === 'collapsed' ? STRIP_WIDTH : 0)

/** 패널 한 칸 폭을 표가 MIN_TABLE_WIDTH 아래로 줄지 않는 범위로 자른다. leading: 표 앞 고정 열(직업 목록 등) 폭 */
export function clampPanelWidth(
  width: number,
  gridWidth?: number,
  layout: PanelLayout = 'single',
  leading = 0
) {
  const max = gridWidth
    ? (gridWidth - leading - MIN_TABLE_WIDTH - extra(layout)) / columns(layout)
    : Infinity
  return Math.round(Math.max(MIN_PANEL_WIDTH, Math.min(width, Math.max(MIN_PANEL_WIDTH, max))))
}

/** 표 | 패널 grid의 열 정의. 패널 한 칸 폭은 모든 모양에서 같고, 넘치면 표 최소 폭에 맞춰 줄어든다. */
export function panelColumns(width: number, layout: PanelLayout, leading = 0): string {
  const one =
    'max(' +
    MIN_PANEL_WIDTH +
    'px, min(' +
    width +
    'px, (100% - ' +
    (MIN_TABLE_WIDTH + extra(layout) + leading) +
    'px) / ' +
    columns(layout) +
    '))'
  return (
    'minmax(' +
    MIN_TABLE_WIDTH +
    'px,1fr) calc(' +
    one +
    ' * ' +
    columns(layout) +
    ' + ' +
    extra(layout) +
    'px)'
  )
}

function readStoredWidth(key: string, fallback: number): number {
  if (typeof localStorage === 'undefined') return fallback
  const stored = Number(localStorage.getItem(key))
  return Number.isFinite(stored) && stored > 0 ? clampPanelWidth(stored) : fallback
}

/**
 * 화면마다 폭을 따로 기억할 때(예: 스킬 스탯). 없으면 스킬 묶음과 같은 저장값 · 기본 폭을 쓴다.
 * leading: grid에서 표 앞에 고정 폭 열이 하나 있을 때 그 폭(스킬 목록의 직업 목록). 이때 패널은 셋째 칸이다.
 */
export type PanelSplitOptions = { storageKey?: string; defaultWidth?: number; leading?: number }

/**
 * 스킬 묶음의 표 | 패널 폭 조절 손잡이. 손잡이는 표와 메인 패널 사이 하나이고,
 * 비교를 펴 두면 손잡이 이동량을 메인·비교 두 칸이 반씩 나눠 같은 폭을 유지한다.
 */
export function usePanelSplit(
  layout: PanelLayout,
  {
    storageKey = STORAGE_KEY,
    defaultWidth = DEFAULT_PANEL_WIDTH,
    leading = 0
  }: PanelSplitOptions = {}
) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() => readStoredWidth(storageKey, defaultWidth))

  const commit = useCallback(
    (next: number) => {
      const clamped = clampPanelWidth(next, gridRef.current?.clientWidth, layout, leading)
      setWidth(clamped)
      if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, String(clamped))
    },
    [layout, storageKey, leading]
  )

  /** 지금 화면에 보이는 패널 한 칸 폭. 저장값보다 좁게 그려졌을 수 있다. */
  const shown = useCallback(() => {
    const area = gridRef.current?.children[leading ? 2 : 1] as HTMLElement | undefined
    const w = area?.getBoundingClientRect().width
    return w ? (w - extra(layout)) / columns(layout) : width
  }, [layout, width, leading])

  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return
      event.preventDefault()
      const startX = event.clientX
      const start = shown()
      const handle = event.currentTarget
      handle.setPointerCapture?.(event.pointerId)
      const move = (e: PointerEvent): void => commit(start - (e.clientX - startX) / columns(layout))
      const end = (): void => {
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
      }
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', end)
      handle.addEventListener('pointercancel', end)
    },
    [commit, layout, shown]
  )

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const dx = event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP
      commit(shown() - dx / columns(layout))
    },
    [commit, layout, shown]
  )

  const reset = useCallback(() => commit(defaultWidth), [commit, defaultWidth])

  return { gridRef, width, startDrag, onKeyDown, reset }
}
