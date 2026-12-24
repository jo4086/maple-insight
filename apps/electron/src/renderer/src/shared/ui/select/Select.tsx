import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type SelectOption = { value: string; label: React.ReactNode; disabled?: boolean }

type SelectProps = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  /** 접근성 이름(보이는 label이 없을 때) */
  'aria-label'?: string
  disabled?: boolean
  /** md: 기본 36px, sm: 32px(머리글 · 표 안), lg: 40px(폼) */
  size?: 'sm' | 'md' | 'lg'
  /** 버튼 폭 등 추가 클래스(예: w-full, w-48) */
  className?: string
  /** 값 글꼴을 고정폭으로(버전 · ID) */
  mono?: boolean
}

const HEIGHT = { sm: 'h-8 text-caption', md: 'h-9 text-small', lg: 'h-10 text-body' }

/** 채운 아래 삼각형(▼). 선의 V자 대신 기준 이미지처럼 작은 면으로 보인다. */
function Caret({ open }: { open: boolean }): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`pointer-events-none size-5 shrink-0 text-app-muted transition-transform ${open ? 'rotate-180' : ''}`}
    >
      <path fill="currentColor" d="M7 10l5 5 5-5z" />
    </svg>
  )
}

/**
 * 공용 선택 상자(기본 select 대신). 거의 직각 모서리 · 오른쪽 여백을 둔 ▼ · 앱 색에 맞춘 목록.
 * 목록은 body에 띄워(fixed) 표 · 패널의 overflow에 잘리지 않는다. 키보드: ↑↓ · Home/End · Enter/Space · Esc · 글자 입력으로 찾기.
 */
export function Select({
  value,
  options,
  onChange,
  'aria-label': ariaLabel,
  disabled = false,
  size = 'md',
  className = '',
  mono = false
}: SelectProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean }>()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const id = useId()
  const selected = options.findIndex((o) => o.value === value)
  const enabled = (i: number) => i >= 0 && i < options.length && !options[i].disabled

  function place() {
    const r = button.current?.getBoundingClientRect()
    if (!r) return
    // 아래 공간이 모자라면 위로 연다(목록 최대 288px).
    const up = window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom
    setRect({ left: r.left, top: up ? r.top - 4 : r.bottom + 4, width: r.width, up })
  }
  function show() {
    if (disabled) return
    place()
    setActive(selected >= 0 ? selected : options.findIndex((o) => !o.disabled))
    setOpen(true)
  }
  function close(focus = true) {
    setOpen(false)
    if (focus) button.current?.focus()
  }
  function pick(i: number) {
    if (!enabled(i)) return
    if (options[i].value !== value) onChange(options[i].value)
    close()
  }
  function step(from: number, by: number) {
    for (let i = from + by; i >= 0 && i < options.length; i += by) if (enabled(i)) return i
    return from
  }

  // 바깥 클릭 · 창 크기 변경이면 닫고, 스크롤하면 버튼을 따라간다.
  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !list.current?.contains(t)) close(false)
    }
    const resize = () => close(false)
    document.addEventListener('mousedown', outside)
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('mousedown', outside)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])
  // 고른 항목이 목록 안에서 보이게 한다.
  useLayoutEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  function onKeyDown(e: React.KeyboardEvent) {
    if (disabled) return
    const keys: Record<string, () => void> = {
      ArrowDown: () => (open ? setActive(step(active, 1)) : show()),
      ArrowUp: () => (open ? setActive(step(active, -1)) : show()),
      Home: () => open && setActive(step(-1, 1)),
      End: () => open && setActive(step(options.length, -1)),
      Enter: () => (open ? pick(active) : show()),
      ' ': () => (open ? pick(active) : show()),
      Escape: () => open && close(),
      Tab: () => open && close(false)
    }
    const run = keys[e.key]
    if (run) {
      if (e.key !== 'Tab') e.preventDefault()
      run()
      return
    }
    // 글자를 치면 그 글자로 시작하는 항목으로 간다(1초 안에 이어 치면 이어 붙여 찾는다).
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now()
      typed.current = {
        text: (now - typed.current.at < 1000 ? typed.current.text : '') + e.key.toLowerCase(),
        at: now
      }
      const label = (o: SelectOption) => (typeof o.label === 'string' ? o.label : o.value)
      const found = options.findIndex(
        (o, i) => enabled(i) && label(o).toLowerCase().startsWith(typed.current.text)
      )
      if (found < 0) return
      if (open) setActive(found)
      else if (options[found].value !== value) onChange(options[found].value)
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        className={`inline-flex min-w-0 items-center justify-between gap-2 rounded-app border border-app-border-strong bg-app-input pr-1.5 pl-3 text-left text-app-text outline-none hover:border-app-muted focus-visible:border-app-accent disabled:cursor-not-allowed disabled:opacity-60 ${open ? 'border-app-accent' : ''} ${HEIGHT[size]} ${mono ? 'font-mono font-semibold' : ''} ${className}`}
      >
        <span className="min-w-0 truncate">{options[selected]?.label ?? ''}</span>
        <Caret open={open} />
      </button>
      {open &&
        rect &&
        createPortal(
          <ul
            ref={list}
            id={id}
            role="listbox"
            aria-label={ariaLabel}
            className="fixed z-50 max-h-72 overflow-auto rounded-app border border-app-border-strong bg-app-surface py-1 shadow-lg"
            style={{
              left: rect.left,
              minWidth: rect.width,
              ...(rect.up ? { bottom: window.innerHeight - rect.top } : { top: rect.top })
            }}
          >
            {options.map((o, i) => (
              <li
                key={o.value + ':' + i}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === selected}
                aria-disabled={o.disabled || undefined}
                onMouseEnter={() => enabled(i) && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
                className={`flex min-h-8 cursor-pointer items-center px-3 whitespace-nowrap ${HEIGHT[size].split(' ')[1]} ${mono ? 'font-mono' : ''} ${
                  o.disabled
                    ? 'cursor-default text-app-dim'
                    : i === selected
                      ? 'bg-app-accent-bg font-semibold text-app-accent'
                      : i === active
                        ? 'bg-app-surface-hover text-app-text'
                        : 'text-app-text'
                } ${i === active && i === selected ? 'outline outline-1 -outline-offset-1 outline-app-accent-border' : ''}`}
              >
                {o.label}
              </li>
            ))}
          </ul>,
          document.body
        )}
    </>
  )
}
