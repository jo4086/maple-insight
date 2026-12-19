import { ArrowDown, ArrowUp } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  formatSkillNumber,
  isLevelDependent,
  skillVariableValue
} from '../../../../../shared/skill-formula'
import type { SkillDetail } from '../../../../../shared/skill-groups'
import { getErrorMessage } from '../../../shared/lib/error-message'
import type { usePanelSplit } from '../panel-split'

import { PANEL_BAR } from './panel-bar'
import { parseSkillMarkup } from './skill-markup'
import { skillSourceSections as sections, type SkillSourceSection as Section } from './skill-markup'

function toggle<T>(items: T[], key: T) {
  return items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
}

/** 원본 문구의 `#c…#` 색 구간과 `#변수`를 강조해 보인다. */
export function SkillMarkup({
  text,
  vars,
  values
}: {
  text: string
  vars: ReadonlySet<string>
  /** 주면 변수 자리에 그 레벨의 계산값을 보인다(공식은 툴팁). */
  values?: (name: string) => { value?: number; formula?: string; constant?: boolean }
}): React.JSX.Element {
  return (
    <>
      {parseSkillMarkup(text, vars).map((token, i) =>
        token.kind === 'var' ? (
          <span
            key={i}
            data-var={token.name}
            title={
              values ? '#' + token.name + ' = ' + (values(token.name).formula ?? '레벨') : undefined
            }
            data-constant={values?.(token.name).constant || undefined}
            className={
              values?.(token.name).constant
                ? 'rounded-sm bg-app-accent-bg px-0.5 font-mono text-app-accent'
                : 'rounded-sm bg-app-info-bg px-0.5 font-mono text-app-info'
            }
          >
            {values && values(token.name).value !== undefined
              ? formatSkillNumber(values(token.name).value!)
              : '#' + token.name}
          </span>
        ) : (
          <span
            key={i}
            data-color={token.color || undefined}
            className={token.color ? 'text-app-warning' : undefined}
          >
            {token.text}
          </span>
        )
      )}
    </>
  )
}

const none: ReadonlySet<string> = new Set()

/** min < 레벨 > max. 꾹 누르면 0.4초 뒤부터 연속으로 넘긴다. */
export function LevelStepper({
  max,
  value,
  setValue
}: {
  max: number
  value: string
  setValue: React.Dispatch<React.SetStateAction<string>>
}): React.JSX.Element {
  function clamp(n: number) {
    return Math.min(max, Math.max(1, Math.trunc(n) || 1))
  }
  const level = clamp(Number(value))
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  function step(delta: number) {
    setValue((v) => String(clamp(clamp(Number(v)) + delta)))
  }
  function stop() {
    clearTimeout(timer.current)
    clearInterval(timer.current)
  }
  // 꾹 누르면 0.4초 뒤부터 연속으로 넘긴다. 키보드(Enter·Space)는 onClick으로 한 칸.
  function hold(delta: number) {
    return {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return
        step(delta)
        stop()
        timer.current = setTimeout(() => {
          timer.current = setInterval(() => step(delta), 80)
        }, 400)
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onClick: (e: React.MouseEvent) => {
        if (e.detail === 0) step(delta)
      }
    }
  }
  useEffect(() => stop, [])
  useEffect(() => {
    if (level === 1 || level === max) stop()
  }, [level, max])
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-3 [&_button]:rounded [&_button]:border [&_button]:border-app-border-strong [&_button]:bg-app-input [&_button]:whitespace-nowrap [&_button]:px-2 [&_button]:py-1 [&_button:disabled]:opacity-40">
      <button onClick={() => setValue('1')}>min</button>
      <button aria-label="이전 레벨" disabled={level === 1} {...hold(-1)}>
        &lt;
      </button>
      <input
        className="w-12 [appearance:textfield] rounded border border-app-border-strong bg-app-input p-1 text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        type="number"
        aria-label="스킬 레벨"
        min={1}
        max={max}
        value={value}
        onChange={(e) =>
          setValue(e.target.value === '' ? '' : String(clamp(e.target.valueAsNumber)))
        }
        onBlur={() => setValue(String(level))}
      />
      <button aria-label="다음 레벨" disabled={level === max} {...hold(1)}>
        &gt;
      </button>
      <button onClick={() => setValue(String(max))}>max</button>
    </div>
  )
}

/** 한 레벨의 설명. h 설명의 #변수를 그 레벨 값으로 계산해 색으로 강조하고, 원문과 다르면 원문도 보인다. */
export function LevelText({
  detail,
  level
}: {
  detail: SkillDetail
  level: number
}): React.JSX.Element {
  const template = typeof detail.h?.h === 'string' ? detail.h.h : ''
  const common = new Map(detail.common.map((row) => [row.name, String(row.value).trim()]))
  const vars = new Set(common.keys())
  const current = detail.levels.find((row) => row.level === level)
  // 계산한 설명(원문 표기 그대로)과 원문이 같으면 강조된 계산 설명 하나만 보인다.
  const plain = template.replace(/#([A-Za-z][A-Za-z0-9_]*)/g, (mark, name: string) => {
    for (let n = name.length; n > 0; n -= 1) {
      const key = name.slice(0, n)
      if (!vars.has(key) && key !== 'x') continue
      const v = skillVariableValue(key, common, level)
      return v === undefined ? mark : formatSkillNumber(v) + name.slice(n)
    }
    return mark
  })
  return (
    <>
      {template && (
        <p data-computed className="whitespace-pre-wrap break-words leading-6">
          <SkillMarkup
            text={template}
            vars={vars}
            values={(name) => ({
              value: skillVariableValue(name, common, level),
              formula: common.get(name),
              constant: !isLevelDependent(name, common)
            })}
          />
        </p>
      )}
      {(!template || plain !== current?.desc) && (
        <>
          {template && (
            <p className="mt-3 text-caption text-app-muted">
              계산한 설명과 ms_skillLevel 원문이 다릅니다. 원문:
            </p>
          )}
          <p className="whitespace-pre-wrap break-words leading-6">
            {current?.desc ? (
              <SkillMarkup text={current.desc} vars={none} />
            ) : (
              '레벨 설명이 없습니다.'
            )}
          </p>
        </>
      )}
    </>
  )
}

function LevelView({ detail }: { detail: SkillDetail }): React.JSX.Element {
  const [value, setValue] = useState('1')
  const max = detail.maxLevel
  const level = Math.min(max, Math.max(1, Math.trunc(Number(value)) || 1))
  return (
    <>
      <LevelStepper max={max} value={value} setValue={setValue} />
      <p data-current-level className="pb-2 font-semibold">
        현재 {level}레벨
      </p>
      <LevelText detail={detail} level={level} />
    </>
  )
}

function Fields({ detail, section }: { detail: SkillDetail; section: Section }): React.JSX.Element {
  if (section === '스킬 레벨') return <LevelView detail={detail} />
  const vars = new Set(detail.common.map((row) => row.name))
  const rows =
    section === '스킬 공식'
      ? detail.common
      : Object.entries(section === '스킬 정보' ? detail.skill : (detail.h ?? {}))
          .filter(([key]) => key !== 'skillID')
          .map(([name, value]) => ({ name, value }))
  return (
    <table className="w-full table-fixed text-left [&_td]:py-2 [&_th]:py-2">
      <thead className="text-app-muted">
        <tr>
          <th className="w-24">항목</th>
          <th>값</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, value }, i) => (
          <tr className="border-t border-app-border align-top" key={name + i}>
            <td className="break-all pr-2 font-mono">{name}</td>
            <td className="whitespace-pre-wrap break-words">
              {section === '스킬 공식' ? (
                String(value)
              ) : (
                <SkillMarkup text={String(value)} vars={vars} />
              )}
            </td>
          </tr>
        ))}
        {!rows.length && (
          <tr>
            <td colSpan={2}>원본 항목이 없습니다.</td>
          </tr>
        )}
      </tbody>
    </table>
  )
}

/**
 * 스크롤 영역. 맨 위가 가려지면 위쪽 가운데에 위 화살표, 맨 아래가 가려지면 아래쪽 가운데에 아래 화살표 버튼을 띄워
 * 누르면 바로 맨 위·맨 아래로 간다.
 */
function ScrollJump({ children }: { children: React.ReactNode }): React.JSX.Element {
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
  const button =
    'absolute left-1/2 z-10 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-app-border-strong bg-app-surface text-app-accent shadow hover:bg-app-surface-hover'
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        className="h-full overflow-auto px-4 [scrollbar-gutter:stable]"
        onScroll={measure}
      >
        <div ref={content}>{children}</div>
      </div>
      {!edge.top && (
        <button
          data-jump-top
          aria-label="맨 위로"
          className={button + ' top-2'}
          onClick={() => jump('top')}
        >
          <ArrowUp aria-hidden size={18} strokeWidth={3} />
        </button>
      )}
      {!edge.bottom && (
        <button
          data-jump-bottom
          aria-label="맨 아래로"
          className={button + ' bottom-2'}
          onClick={() => jump('bottom')}
        >
          <ArrowDown aria-hidden size={18} strokeWidth={3} />
        </button>
      )}
    </div>
  )
}

/**
 * 한 skillID의 원본 상세. 메인 패널은 표와의 폭 조절 손잡이(`split`)와 닫기를 갖고,
 * 비교 패널은 둘 다 없이(탭에서 닫는다) 같은 폭으로 붙는다.
 */
export function SkillSourcePanel({
  version,
  skillId,
  open,
  setOpen,
  close,
  split,
  label
}: {
  version: string
  skillId: string
  open: Section[]
  setOpen: (open: Section[]) => void
  close?: () => void
  split?: Pick<ReturnType<typeof usePanelSplit>, 'startDrag' | 'onKeyDown' | 'reset'>
  /** 패널 이름(접근성). 기본은 메인 패널. */
  label?: string
}): React.JSX.Element {
  const [detail, setDetail] = useState<SkillDetail>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void window.api.skillGroupDetail({ version, skillId }).then(
      (value) => {
        if (active) setDetail(value)
      },
      (err) => {
        if (active) setError(getErrorMessage(err))
      }
    )
    return () => {
      active = false
    }
  }, [version, skillId])
  const title = (
    <>
      <strong data-selectable className="font-mono">
        {skillId}
      </strong>
      {detail?.skill.skillName && (
        <span data-selectable className="truncate">
          {detail.skill.skillName}
        </span>
      )}
    </>
  )
  return (
    <aside
      aria-label={label ?? '스킬 원본'}
      className="relative flex min-h-0 min-w-0 flex-col border-l border-app-border bg-app-surface"
    >
      {split && (
        <div
          role="separator"
          aria-label="스킬 원본 패널 폭 조절"
          aria-orientation="vertical"
          tabIndex={0}
          className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none hover:bg-app-accent"
          onPointerDown={split.startDrag}
          onKeyDown={split.onKeyDown}
          onDoubleClick={split.reset}
        />
      )}
      {close && (
        // 메인 패널은 닫기 줄을 스크롤 밖에 고정한다. 높이는 비교 탭 줄(PANEL_BAR)과 같아서, 아래 skillID·이름부터는 두 패널의 시작 높이가 같다.
        <div
          data-panel-bar
          className={
            PANEL_BAR +
            ' flex shrink-0 items-end gap-2 border-b border-app-border bg-app-surface-2 px-4'
          }
        >
          {/* 비교 탭 줄의 「접기」와 같은 아래 정렬·여백 */}
          <button className="ml-auto pb-1.5 text-app-accent" onClick={close}>
            닫기
          </button>
        </div>
      )}
      <ScrollJump>
        <div className="flex items-center gap-2 py-3">{title}</div>
        {error ? (
          <p role="alert">{error}</p>
        ) : detail ? (
          sections.map((section) => {
            const expanded = open.includes(section)
            return (
              <div key={section}>
                <button
                  data-section={section}
                  aria-expanded={expanded}
                  className="flex h-7 w-full items-center justify-between border border-app-border-strong px-2 text-left font-semibold"
                  onClick={() => setOpen(toggle(open, section) as Section[])}
                >
                  {section}
                  <span className="text-app-muted">{expanded ? '−' : '+'}</span>
                </button>
                {expanded && (
                  <div className="px-2 pb-3">
                    <Fields detail={detail} section={section} />
                  </div>
                )}
              </div>
            )
          })
        ) : (
          <p>불러오는 중…</p>
        )}
      </ScrollJump>
    </aside>
  )
}
