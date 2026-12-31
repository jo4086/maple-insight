import { useVirtualizer } from '@tanstack/react-virtual'
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { EquipmentDetail } from '../../../../../shared/equipment-browser'
import { tooltipModel } from '../../../../../shared/gear-tooltip'
import { HoverTooltip } from '../tooltip/GearTooltip'

import { applyRange, type Row } from './filters'
import { useIcons } from './useIcons'

const columns =
  'grid grid-cols-[56px_90px_minmax(0,2fr)_140px_88px_minmax(0,1fr)_32px] items-center gap-2 border-b border-app-border px-2'
// 아이콘 칸 44px(아이콘 99%가 42px 이하) + 위아래 여백
const height = 52

type Hover = { row: Row; x: number; y: number }
export function EquipmentTable({
  rows,
  sets,
  version,
  selection,
  select,
  jump,
  hidden,
  onHide,
  levelOrder,
  onLevelOrder
}: {
  levelOrder: 'asc' | 'desc'
  onLevelOrder: () => void
  rows: Row[]
  sets: Record<number, string>
  selection: Set<number>
  select: (ids: Set<number>) => void
  jump: { id: number } | null
  hidden: Set<number>
  onHide: (hide: boolean) => void
  version: string
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroll.current,
    estimateSize: () => height,
    overscan: 0
  })
  const items = virtual.getVirtualItems()
  const icons = useIcons(items.map((item) => rows[item.index].id).join(','))
  const cache = useRef(new Map<number, EquipmentDetail>())
  const [hover, setHover] = useState<(Hover & EquipmentDetail) | null>(null)
  const target = useRef<Hover | null>(null)
  function close() {
    target.current = null
    setHover(null)
  }
  const anchor = useRef<number | null>(null)
  const dragging = useRef(false)
  const selectionRef = useRef(selection)
  selectionRef.current = selection
  // 누를 때의 선택과 더하기/빼기 방향. 끄는 동안 이 기준에 범위를 적용한다.
  const base = useRef<ReadonlySet<number>>(new Set())
  const adding = useRef(true)
  // 길게 누르기(450ms) 대기: 그 전에 움직이면 글자 선택(복사)으로 두고, 시간이 지나면 행 선택 모드로 들어간다
  const press = useRef<{ timer: number; x: number; y: number; index: number; id: number } | null>(
    null
  )
  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  function begin(index: number, id: number, range: boolean) {
    dragging.current = true
    base.current = selectionRef.current
    if (range && anchor.current !== null) adding.current = true
    else {
      anchor.current = index
      adding.current = !selectionRef.current.has(id)
    }
    window.getSelection()?.removeAllRanges()
    select(applyRange(base.current, rows, anchor.current, index, adding.current))
  }
  useEffect(() => {
    function stop() {
      dragging.current = false
      cancelPress()
    }
    function move(e: MouseEvent) {
      const p = press.current
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) cancelPress()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        stop()
        close()
      }
    }
    window.addEventListener('mouseup', stop)
    window.addEventListener('mousemove', move)
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('mouseup', stop)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useLayoutEffect(() => {
    if (!selection.size && !dragging.current) anchor.current = null
  }, [selection])
  useLayoutEffect(() => {
    dragging.current = false
    anchor.current = null
    close()
    if (scroll.current) scroll.current.scrollTop = 0
  }, [rows])
  useLayoutEffect(() => {
    if (!jump) return
    const index = rows.findIndex((row) => row.id === jump.id)
    if (index >= 0 && scroll.current) {
      anchor.current = index
      scroll.current.scrollTop = Math.max(
        0,
        index * height - (scroll.current.clientHeight - height) / 2
      )
    }
  }, [jump, rows])
  async function show(next: Hover) {
    if (dragging.current) return
    target.current = next
    const id = next.row.id
    const detail = cache.current.get(id) ?? (await window.api.getEquipment(version, id))
    if (!detail) return
    cache.current.set(id, detail)
    if (target.current === next) setHover({ ...next, ...detail })
  }
  const model = hover ? tooltipModel(hover.gear, null, hover.set, 0) : null
  return (
    // 머리 줄과 목록 사이에 바깥 열의 gap이 끼지 않도록 한 묶음으로 둔다
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={columns + ' min-h-9 bg-app-surface-2 font-semibold text-app-muted'}>
        <span className="sr-only">아이콘</span>
        <span className="col-start-2">ID</span>
        <span>이름</span>
        <span>종류</span>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-left font-semibold hover:text-app-text"
          aria-label={`요구 레벨 ${levelOrder === 'asc' ? '오름차순' : '내림차순'} (눌러서 바꾸기)`}
          onClick={onLevelOrder}
        >
          요구 레벨
          {levelOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
        </button>
        <span>세트 이름</span>
      </div>
      <div ref={scroll} className="min-h-0 flex-1 overflow-auto" onScroll={close}>
        {!rows.length && <p className="p-8 text-center text-app-muted">검색 결과가 없습니다.</p>}
        <div className="relative" style={{ height: virtual.getTotalSize() }}>
          {items.map((item) => {
            const row = rows[item.index]
            const icon = icons[row.id]
            const set = row.setItemId == null ? undefined : sets[row.setItemId]
            return (
              <div
                key={row.id}
                data-row={row.id}
                onMouseDown={(e) => {
                  if (e.button !== 0) return
                  close()
                  // Ctrl · Shift 클릭은 바로 선택. 선택이 이미 있으면 짧은 클릭도 그 행을 더하거나 뺀다.
                  if (e.ctrlKey || e.shiftKey) {
                    e.preventDefault()
                    begin(item.index, row.id, e.shiftKey)
                    return
                  }
                  cancelPress()
                  const index = item.index
                  const id = row.id
                  press.current = {
                    x: e.clientX,
                    y: e.clientY,
                    index,
                    id,
                    timer: window.setTimeout(() => {
                      press.current = null
                      begin(index, id, false)
                    }, 450)
                  }
                }}
                onMouseUp={() => {
                  const p = press.current
                  if (!p || p.id !== row.id) return
                  cancelPress()
                  // 선택 모드(선택 1개 이상)에서의 짧은 클릭은 그 행만 더하거나 뺀다
                  if (selectionRef.current.size && !window.getSelection()?.toString()) {
                    begin(p.index, p.id, false)
                    dragging.current = false
                  }
                }}
                onMouseEnter={() => {
                  if (dragging.current && anchor.current !== null) {
                    window.getSelection()?.removeAllRanges()
                    select(
                      applyRange(base.current, rows, anchor.current, item.index, adding.current)
                    )
                  }
                }}

                className={
                  columns +
                  ' absolute inset-x-0 top-0 tabular-nums ' +
                  (selection.has(row.id) ? 'bg-app-accent-bg ' : 'hover:bg-app-surface-2 ') +
                  (hidden.has(row.id) ? 'opacity-50' : '')
                }
                style={{ height, transform: 'translateY(' + item.start + 'px)' }}
              >
                <div
                  className="mx-auto grid size-11 place-items-center rounded-app border border-app-border bg-app-surface-2 p-0.5"
                  onMouseEnter={(e) => void show({ row, x: e.clientX, y: e.clientY }).catch(close)}
                  onMouseLeave={close}
                >
                  {icon ? (
                    <img
                      alt=""
                      draggable={false}
                      src={icon}
                      className="pointer-events-none max-h-full max-w-full object-contain [image-rendering:pixelated]"
                    />
                  ) : (
                    '–'
                  )}
                </div>
                {/* 글자 칸은 끌어서 선택 · 복사할 수 있다(앱 기본은 선택 불가) */}
                <span data-selectable className="text-app-muted">
                  {row.id}
                </span>
                <span data-selectable className="truncate" title={row.name}>
                  {row.name}
                </span>
                <span data-selectable>{row.kind}</span>
                <span data-selectable>{row.reqLevel}</span>
                <span data-selectable className="truncate text-app-muted" title={set}>
                  {set || '–'}
                </span>
                {selection.has(row.id) && (
                  <button
                    aria-label={hidden.has(row.id) ? '보이기' : '숨기기'}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => onHide(!hidden.has(row.id))}
                  >
                    {hidden.has(row.id) ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {hover && model && (
        <HoverTooltip
          model={{
            ...model,
            name: model.name || hover.row.name,
            icon: icons[hover.row.id] ?? undefined
          }}
          ids={[]}
          x={hover.x}
          y={hover.y}
        />
      )}
    </div>
  )
}
