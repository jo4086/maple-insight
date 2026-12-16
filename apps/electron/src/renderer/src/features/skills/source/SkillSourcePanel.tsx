import { useEffect, useRef, useState } from 'react'

import type { SkillDetail } from '../../../../../shared/skill-groups'
import { getErrorMessage } from '../../../shared/lib/error-message'
import type { useCompareSplit } from '../../compare/compare-split'

import { parseSkillMarkup } from './skill-markup'
import { skillSourceSections as sections, type SkillSourceSection as Section } from './skill-markup'

function toggle<T>(items: T[], key: T) {
  return items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
}

/** 원본 문구의 `#c…#` 색 구간과 `#변수`를 강조해 보인다. */
export function SkillMarkup({
  text,
  vars
}: {
  text: string
  vars: ReadonlySet<string>
}): React.JSX.Element {
  return (
    <>
      {parseSkillMarkup(text, vars).map((token, i) =>
        token.kind === 'var' ? (
          <span
            key={i}
            data-var
            className="rounded-sm bg-app-info-bg px-0.5 font-mono text-app-info"
          >
            #{token.name}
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

function LevelView({ detail }: { detail: SkillDetail }): React.JSX.Element {
  const [value, setValue] = useState('1')
  const max = detail.maxLevel
  function clamp(n: number) {
    return Math.min(max, Math.max(1, Math.trunc(n) || 1))
  }
  const level = clamp(Number(value))
  const current = detail.levels.find((row) => row.level === level)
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
    <>
      <div className="flex flex-wrap items-center gap-2 py-3 [&_button]:rounded [&_button]:border [&_button]:border-app-border-strong [&_button]:bg-app-input [&_button]:whitespace-nowrap [&_button]:px-2 [&_button]:py-1 [&_button:disabled]:opacity-40">
        Level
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
        <button onClick={() => setValue('1')}>min</button>
        <button onClick={() => setValue(String(max))}>max</button>
      </div>
      <p className="whitespace-pre-wrap break-words leading-6">
        {current?.desc ? <SkillMarkup text={current.desc} vars={none} /> : '레벨 설명이 없습니다.'}
      </p>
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

export function SkillSourcePanel({
  version,
  skillId,
  open,
  setOpen,
  close,
  split
}: {
  version: string
  skillId: string
  open: Section[]
  setOpen: (open: Section[]) => void
  close: () => void
  split: ReturnType<typeof useCompareSplit>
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
  return (
    <aside className="relative min-w-0 border-l border-app-border bg-app-surface">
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
      <div className="h-full overflow-auto px-4 [scrollbar-gutter:stable]">
        <div className="flex items-center gap-2 py-3">
          <strong className="font-mono">{skillId}</strong>
          <button className="ml-auto text-app-accent" onClick={close}>
            닫기
          </button>
        </div>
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
      </div>
    </aside>
  )
}
