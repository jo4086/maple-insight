import { useCallback, useContext, useEffect, useRef, useState } from 'react'

import type { SkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { PANEL_BAR } from './source/panel-bar'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'

/**
 * 「비교 N」·「비교 보기」·「정보 보기」 한 벌. 정보 보기는 메인 패널을 바꾸고,
 * 비교 보기는 지금 메인에 딸린 비교 탭을 더한다(메인이 없으면 메인으로 연다).
 */
export function InspectButtons({ skillId }: { skillId: string }): React.JSX.Element {
  const ctx = useContext(SkillInspectContext)
  if (!ctx) throw new Error('InspectButtons needs SkillInspectContext')
  const { selection, inspect, compare } = ctx
  const count = compare.entry(skillId)?.tabs.length ?? 0
  const current = compare.entry(selection)
  const inTabs = !!current?.tabs.includes(skillId)
  const shown = inTabs && !current!.collapsed && current!.active === skillId
  const button =
    'whitespace-nowrap px-3 py-1.5 hover:bg-app-surface-hover aria-pressed:bg-app-accent aria-pressed:text-app-accent-contrast'
  return (
    <span className="mr-2 flex items-center justify-end gap-1 justify-self-end">
      {count > 0 && (
        <span
          data-compare-count
          className="text-caption text-app-muted"
          title="이 스킬에 열어 둔 비교 탭"
        >
          비교 {count}
        </span>
      )}
      <button
        data-compare
        disabled={selection === skillId}
        // 현재 메인의 비교 목록에 있으면 접혀 있어도 강조한다. 지금 보이는 탭은 진하게, 나머지는 옅게.
        aria-pressed={inTabs}
        data-compare-shown={shown || undefined}
        className={
          'whitespace-nowrap px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 ' +
          (shown
            ? 'bg-app-accent text-app-accent-contrast'
            : inTabs
              ? 'bg-app-accent-bg text-app-accent hover:bg-app-surface-hover'
              : 'hover:bg-app-surface-hover')
        }
        title={selection ? selection + '과 나란히 보기' : '정보 보기로 엽니다'}
        onClick={() => (selection ? compare.add(selection, skillId) : inspect(skillId))}
      >
        비교 보기
      </button>
      <button
        data-inspect
        aria-pressed={selection === skillId}
        className={button}
        onClick={() => inspect(skillId)}
      >
        정보 보기
      </button>
    </span>
  )
}

const STEP = 160

/** 메인 패널 옆 비교 영역: 탭 줄(넘치면 ◀ ▶와 +N), 접기, 선택 탭의 원본 패널. */
export function SkillCompareArea({
  main,
  version,
  compare,
  open,
  setOpen
}: {
  main: string
  version: string
  compare: SkillCompare
  open: Section[]
  setOpen: (open: Section[]) => void
}): React.JSX.Element | null {
  const entry = compare.entry(main)
  const strip = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState({ left: 0, right: 0 })
  const measure = useCallback(() => {
    const el = strip.current
    if (!el) return
    const tabs = [...el.querySelectorAll<HTMLElement>('[role="tab"]')]
    const view = { from: el.scrollLeft, to: el.scrollLeft + el.clientWidth }
    setHidden({
      left: tabs.filter((t) => t.offsetLeft + t.offsetWidth <= view.from + 1).length,
      right: tabs.filter((t) => t.offsetLeft >= view.to - 1).length
    })
  }, [])
  const tabs = entry?.tabs.join(',')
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
  }, [measure, tabs, entry?.active, entry?.collapsed])
  if (!entry) return null
  if (entry.collapsed)
    return (
      <button
        data-compare-expand
        aria-label={'비교 ' + entry.tabs.length + '개 펼치기'}
        className="flex min-h-0 flex-col items-center gap-2 border-l border-app-border bg-app-surface-2 py-3 text-app-accent hover:bg-app-surface-hover"
        onClick={() => compare.collapse(main, false)}
      >
        <span aria-hidden>‹</span>
        {/* writing-mode 세로쓰기는 글꼴에 따라 한글이 눕거나 겹쳐서 한 자씩 쌓는다. */}
        <span className="flex flex-col items-center text-caption font-semibold leading-tight">
          <span>비</span>
          <span>교</span>
        </span>
        <span className="rounded-full bg-app-accent-bg px-1.5 text-caption font-semibold leading-5 text-app-accent">
          {entry.tabs.length}
        </span>
      </button>
    )
  const scroll = (dx: number) => strip.current?.scrollBy?.({ left: dx, behavior: 'smooth' })
  return (
    <div data-compare-area className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)]">
      <div
        className={
          PANEL_BAR +
          ' flex min-w-0 items-end gap-1 border-b border-l border-app-border bg-app-surface-2 pr-2'
        }
      >
        <button
          aria-label="앞 비교 탭"
          disabled={!hidden.left}
          className="px-1 pb-1.5 text-app-muted disabled:opacity-30"
          onClick={() => scroll(-STEP)}
        >
          ◀
        </button>
        {hidden.left > 0 && (
          <span data-compare-more-left className="pb-1.5 text-caption text-app-muted">
            +{hidden.left}
          </span>
        )}
        <div
          ref={strip}
          role="tablist"
          aria-label="비교 탭"
          className="relative flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]"
          onScroll={measure}
          onWheel={(e) => {
            if (e.deltaY && strip.current) strip.current.scrollLeft += e.deltaY
          }}
        >
          {entry.tabs.map((id) => (
            <div
              key={id}
              role="tab"
              tabIndex={0}
              aria-selected={entry.active === id}
              className="-mb-px flex h-8 shrink-0 cursor-pointer items-center gap-2 border border-app-border bg-app-surface px-3 font-mono aria-selected:border-t-2 aria-selected:border-t-app-accent aria-selected:border-b-app-surface aria-selected:font-bold aria-selected:text-app-accent"
              onClick={() => compare.activate(main, id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') compare.activate(main, id)
              }}
              onAuxClick={(e) => {
                if (e.button === 1) compare.close(main, id)
              }}
            >
              {id}
              <button
                aria-label={id + ' 비교 닫기'}
                className="text-app-muted hover:text-app-danger"
                onClick={(e) => {
                  e.stopPropagation()
                  compare.close(main, id)
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {hidden.right > 0 && (
          <span data-compare-more className="pb-1.5 text-caption text-app-muted">
            +{hidden.right}
          </span>
        )}
        <button
          aria-label="뒤 비교 탭"
          disabled={!hidden.right}
          className="px-1 pb-1.5 text-app-muted disabled:opacity-30"
          onClick={() => scroll(STEP)}
        >
          ▶
        </button>
        <button
          data-compare-collapse
          className="whitespace-nowrap pb-1.5 pl-1 text-app-accent"
          onClick={() => compare.collapse(main, true)}
        >
          접기
        </button>
      </div>
      <SkillSourcePanel
        key={entry.active}
        label="비교 스킬 원본"
        version={version}
        skillId={entry.active}
        open={open}
        setOpen={setOpen}
      />
    </div>
  )
}
