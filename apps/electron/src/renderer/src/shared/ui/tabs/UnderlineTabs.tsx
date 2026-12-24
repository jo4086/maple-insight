import { useRef } from 'react'

export type UnderlineTab<T extends string> = { id: T; label: React.ReactNode }

/**
 * 밑줄 탭(공용, 2026-12-25 사용자). 고른 탭은 accent 밑줄과 글자색.
 * 키보드: ←/→ 이웃 탭, Home/End 처음 · 끝(고르면서 포커스도 옮긴다). 고른 탭만 Tab 순서에 든다.
 * idPrefix를 주면 탭 id가 `<idPrefix>-<id>`, aria-controls가 `<panelPrefix>-<id>`가 된다(표 패널의 aria-labelledby용).
 */
export function UnderlineTabs<T extends string>({
  name,
  tabs,
  active,
  onSelect,
  idPrefix,
  panelPrefix,
  className = ''
}: {
  name: string
  tabs: readonly UnderlineTab<T>[]
  active: T
  onSelect: (id: T) => void
  idPrefix?: string
  panelPrefix?: string
  className?: string
}): React.JSX.Element {
  const buttons = useRef<Partial<Record<string, HTMLButtonElement>>>({})
  const move = (to: number) => {
    const next = tabs[(to + tabs.length) % tabs.length].id
    onSelect(next)
    buttons.current[next]?.focus({ preventScroll: true })
  }
  return (
    <div aria-label={name} className={'flex gap-2 ' + className} role="tablist">
      {tabs.map(({ id, label }, index) => (
        <button
          aria-controls={panelPrefix ? `${panelPrefix}-${id}` : undefined}
          aria-selected={active === id}
          className={`shrink-0 border-x-0 border-t-0 border-b-2 bg-transparent px-3 py-2 text-small font-semibold ${active === id ? 'border-app-accent text-app-accent' : 'border-transparent text-app-muted hover:text-app-text'}`}
          id={idPrefix ? `${idPrefix}-${id}` : undefined}
          key={id}
          ref={(button) => {
            if (button) buttons.current[id] = button
          }}
          role="tab"
          tabIndex={active === id ? 0 : -1}
          type="button"
          onClick={() => onSelect(id)}
          onKeyDown={(event) => {
            const to =
              event.key === 'ArrowLeft'
                ? index - 1
                : event.key === 'ArrowRight'
                  ? index + 1
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? tabs.length - 1
                      : null
            if (to === null) return
            event.preventDefault()
            move(to)
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
