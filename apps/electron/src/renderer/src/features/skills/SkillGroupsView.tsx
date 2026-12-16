import { Fragment, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  target,
  type Candidate,
  type GroupAction,
  type SkillGroup,
  type SkillDetail
} from '../../../../shared/skill-groups'
import { getErrorMessage } from '../../shared/lib/error-message'
import { useCompareSplit } from '../compare/compare-split'

import { createAction, simpleCandidates } from './group-model'
import { useSkillGroups } from './useSkillGroups'

const labels = { copy: '복사본', same: '같은 공식', diff: '공식 여러 종' }
const input = 'h-9 rounded-md border border-app-border-strong bg-app-input px-3'
const bar = 'flex flex-wrap items-center gap-3 border-b border-app-border py-3'
function GroupEdit({
  group,
  apply
}: {
  group: SkillGroup
  apply: (action: GroupAction) => void
}): React.JSX.Element {
  const [name, setName] = useState(group.name)
  const [id, setId] = useState('')
  const ref = target(group)
  return (
    <>
      <div className={bar}>
        <input
          className={input}
          aria-label="묶음 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          className="action-secondary"
          disabled={!name.trim() || name.trim() === group.name}
          onClick={() => apply({ changes: { update: [{ ...ref, name }] } })}
        >
          이름 고치기
        </button>
        <input
          className={input}
          aria-label="추가할 skillID"
          placeholder="skillID 입력"
          value={id}
          onChange={(e) => setId(e.target.value.trim())}
        />
        <button
          className="action-secondary"
          disabled={!/^\d+$/.test(id)}
          onClick={() =>
            apply({
              changes: {
                update: [{ ...ref, addMembers: [{ skillId: id, skillName: '', jobId: '' }] }]
              }
            })
          }
        >
          구성 넣기
        </button>
        {group.members.length === 2 && <span>구성이 2개이면 해체만 가능합니다.</span>}
      </div>
      {group.members.map((m) => (
        <div className={bar} key={m.skillId}>
          <span className="w-28 font-mono">{m.skillId}</span>
          {m.skillName} · jobID {m.jobId}
          <button
            className="action-secondary ml-auto"
            disabled={group.members.length <= 2}
            onClick={() => apply({ changes: { update: [{ ...ref, removeMembers: [m.skillId] }] } })}
          >
            빼기
          </button>
        </div>
      ))}
    </>
  )
}
function toggle(items: string[], key: string) {
  return items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
}
const sections = ['스킬 정보', '스킬 설명', '스킬 공식', '스킬 레벨'] as const
type Section = (typeof sections)[number]

function visibleMembers(row: Candidate, hidden: Set<string>, showHidden: boolean) {
  return row.members.filter((m) => showHidden || !hidden.has(m.skillId))
}

function Details({
  row,
  hidden,
  showHidden,
  checked,
  setChecked,
  apply,
  inspect,
  selection
}: {
  row: Candidate
  hidden: Set<string>
  showHidden: boolean
  checked: string[]
  setChecked: (ids: string[]) => void
  apply: (action: GroupAction) => void
  inspect: (skillId: string) => void
  selection?: string
}): React.JSX.Element {
  const visible = visibleMembers(row, hidden, showHidden)
  const members = visible.filter((m) => checked.includes(m.skillId))
  function submit(hide: boolean) {
    if (members.length >= 2) apply(createAction([{ ...row, members }], hide))
  }
  if (!visible.length)
    return <p className="py-2 text-app-muted">모든 구성 스킬이 숨겨져 있습니다.</p>
  const cols =
    'grid grid-cols-[36px_24px_96px_minmax(120px,1fr)_72px_minmax(80px,1fr)_160px] items-center gap-2'
  return (
    <div data-members className="border border-r-0 border-app-border-strong bg-app-bg">
      <div className={cols + ' h-8 border-b border-app-border pl-2 text-caption text-app-muted'}>
        <span>No</span>
        <span />
        <span>skillID</span>
        <span>jobID · 직업</span>
        <span>invisible</span>
        <span />
        <div
          data-member-actions
          className="flex justify-end gap-1 pr-2 [&_button]:whitespace-nowrap [&_button]:border [&_button]:border-app-border [&_button]:px-2 [&_button]:py-0.5 [&_button]:font-bold [&_button]:text-app-accent [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40 [&_button:not(:disabled)]:hover:bg-app-surface-hover"
        >
          <button disabled={members.length < 2} onClick={() => submit(false)}>
            묶기
          </button>
          <button disabled={members.length < 2} onClick={() => submit(true)}>
            묶고 숨기기
          </button>
        </div>
      </div>
      {visible.map((m, i) => (
        <div
          key={m.skillId}
          className={cols + ' h-9 border-b border-app-border pl-2 last:border-0'}
        >
          <span className="text-app-muted">{i + 1}</span>
          <input
            aria-label={m.skillId + ' 선택'}
            type="checkbox"
            checked={checked.includes(m.skillId)}
            onChange={() => setChecked(toggle(checked, m.skillId))}
          />
          <span className="font-mono">{m.skillId}</span>
          <span>
            {m.jobId} · {m.jobName || '직업명 없음'} {hidden.has(m.skillId) && ' (숨김)'}
          </span>
          <span className={m.invisible ? 'text-app-warning' : 'text-app-muted'}>
            {m.invisible ? 'True' : 'False'}
          </span>
          <span />
          <button
            data-inspect
            aria-pressed={selection === m.skillId}
            className="mr-2 justify-self-end whitespace-nowrap px-3 py-1.5 hover:bg-app-surface-hover aria-pressed:bg-app-accent aria-pressed:text-app-accent-contrast"
            onClick={() => inspect(m.skillId)}
          >
            정보 보기
          </button>
        </div>
      ))}
    </div>
  )
}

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
        {current?.desc.replaceAll('\\n', '\n') || '레벨 설명이 없습니다.'}
      </p>
    </>
  )
}

function Fields({ detail, section }: { detail: SkillDetail; section: Section }): React.JSX.Element {
  if (section === '스킬 레벨') return <LevelView detail={detail} />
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
              {String(value).replaceAll('\\n', '\n')}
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

function DetailPanel({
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
        aria-label="스킬 상세 패널 폭 조절"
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

export function SkillGroupsView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const focus = params.get('group')
  const grouped = !!focus || params.get('view') === 'groups'
  const { data, busy, status, run } = useSkillGroups(version, !grouped)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string[]>([])
  const [showHidden, setShowHidden] = useState(!!focus)
  const hidden = new Set(data?.hidden.map((m) => m.skillId))
  const [selection, inspect] = useState<string>()
  const [openSections, setOpenSections] = useState<Section[]>([])
  const [memberChecks, setMemberChecks] = useState<Record<string, string[]>>({})
  function clearSelection() {
    setSelected([])
    setMemberChecks({})
  }
  const split = useCompareSplit('maple-insight-skill-groups-body-width', 0)
  const matches = (row: Candidate | SkillGroup) =>
    row.name.toLowerCase().includes(query.trim().toLowerCase())
  const candidates = data?.candidates.filter((r) => matches(r) && (!kind || r.kind === kind)) ?? []
  const groups =
    data?.groups.filter(
      (g) => matches(g) && (showHidden || !g.hidden) && (!focus || g.key === focus)
    ) ?? []
  const rows = grouped ? groups : candidates
  const ids = new Set(selected)
  const picked = groups.filter((g) => ids.has(g.key))
  const choices = candidates.filter((r) => ids.has(r.name))
  const count = grouped ? picked.length : choices.length
  function apply(action: GroupAction) {
    clearSelection()
    inspect(undefined)
    void run(action)
  }
  function tab(groups: boolean) {
    inspect(undefined)
    setParams(groups ? { view: 'groups' } : {})
    setQuery('')
    setKind('')
    setExpanded([])
    clearSelection()
  }
  function changeVisibility(hidden: boolean) {
    const refs = picked.filter((g) => g.hidden !== hidden).map(target)
    apply({ changes: hidden ? { hideGroups: refs } : { showGroups: refs } })
  }
  return (
    <section className="flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
      <div className={bar}>
        <h2 className="mr-4 text-[18px] font-bold">스킬 묶음</h2>
        {['후보', '묶음'].map((label, i) => (
          <button
            key={label}
            aria-pressed={grouped === !!i}
            className={'w-28 shrink-0 ' + (grouped === !!i ? 'action-primary' : 'action-secondary')}
            onClick={() => tab(!!i)}
          >
            {label} {i ? data?.groups.length : !grouped && data?.candidates.length}
          </button>
        ))}
        <span className="ml-auto text-app-muted">{version || '버전을 선택하세요.'}</span>
      </div>
      {status}
      {data && (
        <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className={bar}>
            {focus && (
              <button className="action-secondary" onClick={() => tab(true)}>
                전체 묶음 보기
              </button>
            )}
            <input
              className={input}
              type="search"
              aria-label="이름 검색"
              placeholder="이름 검색"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                clearSelection()
              }}
            />
            {!grouped && (
              <>
                <select
                  className={input}
                  aria-label="형태 필터"
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value)
                    clearSelection()
                  }}
                >
                  <option value="">모든 형태</option>
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  className="action-secondary"
                  onClick={() => {
                    setKind('')
                    setQuery('')
                    setSelected(simpleCandidates(data.candidates))
                  }}
                >
                  복사본 · 같은 공식 전체 선택
                </button>
              </>
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showHidden}
                onChange={(e) => {
                  setShowHidden(e.target.checked)
                  clearSelection()
                  inspect(undefined)
                }}
              />
              숨김 항목 보기
            </label>
            <span className="text-app-muted">{rows.length}개</span>
            <fieldset
              className="ml-auto flex items-center gap-2 disabled:[&_button]:cursor-not-allowed disabled:[&_button]:opacity-40"
              disabled={!count}
            >
              <strong>선택 {count}개</strong>
              {grouped ? (
                <>
                  <button className="action-secondary" onClick={() => changeVisibility(true)}>
                    숨기기
                  </button>
                  <button className="action-secondary" onClick={() => changeVisibility(false)}>
                    보이기
                  </button>
                  <button
                    className="action-secondary"
                    onClick={() => {
                      if (window.confirm(count + '개 묶음을 해체할까요?'))
                        apply({ changes: { delete: picked.map(target) } })
                    }}
                  >
                    해체
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="action-primary"
                    onClick={() => apply(createAction(choices, false))}
                  >
                    묶기
                  </button>
                  <button
                    className="action-secondary"
                    onClick={() => apply(createAction(choices, true))}
                  >
                    묶고 숨기기
                  </button>
                </>
              )}
              <button className="action-secondary" onClick={() => clearSelection()}>
                선택 해제
              </button>
            </fieldset>
          </div>
          <div
            ref={split.gridRef}
            className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
            style={{
              gridTemplateColumns: selection
                ? 'minmax(460px,' + split.width + 'px) minmax(280px,1fr)'
                : 'minmax(0,1fr)'
            }}
          >
            <div className="overflow-auto [scrollbar-gutter:stable]">
              <table className="w-full min-w-[780px] table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
                <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
                  <tr>
                    <th className="w-12">
                      <input
                        type="checkbox"
                        aria-label="검색 결과 전체 선택"
                        checked={!!rows.length && count === rows.length}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked ? rows.map((r) => ('key' in r ? r.key : r.name)) : []
                          )
                        }
                      />
                    </th>
                    <th className="w-1/3">{grouped ? '이름' : '스킬 이름'}</th>
                    {(grouped
                      ? ['구성 수', '숨김', '수정일']
                      : ['형태', 'jobID 수', 'invisible 비율']
                    ).map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                    <th>skillID</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const id = 'key' in row ? row.key : row.name
                    const open = focus === id ? !expanded.includes(id) : expanded.includes(id)
                    return (
                      <Fragment key={id}>
                        <tr
                          onClick={(e) => {
                            if (!busy && !(e.target as Element).closest('input,button,a,label'))
                              setExpanded(toggle(expanded, id))
                          }}
                          className={
                            'cursor-pointer border-b border-app-border ' +
                            (open || ids.has(id)
                              ? 'bg-app-accent-bg'
                              : 'hover:bg-app-surface-hover')
                          }
                        >
                          <td>
                            <input
                              type="checkbox"
                              aria-label={row.name + ' 선택'}
                              checked={ids.has(id)}
                              onChange={() => {
                                setSelected(toggle(selected, id))
                                setMemberChecks({ ...memberChecks, [id]: [] })
                              }}
                            />
                          </td>
                          <td className="font-semibold">{row.name}</td>
                          {'key' in row ? (
                            <>
                              <td>{row.members.length}</td>
                              <td>{row.hidden ? '숨김' : '표시'}</td>
                              <td>{new Date(row.updatedAt).toLocaleDateString('ko-KR')}</td>
                            </>
                          ) : (
                            <>
                              <td>
                                {row.kind === 'diff'
                                  ? '공식 ' + row.formulaCount + '종'
                                  : labels[row.kind]}
                              </td>
                              <td>{row.jobCount}</td>
                              <td>
                                {Math.round((100 * row.invisibleCount) / row.members.length)}% (
                                {row.invisibleCount}/{row.members.length})
                              </td>
                            </>
                          )}
                          <td>
                            <button
                              className="text-app-accent"
                              aria-expanded={open}
                              onClick={() => setExpanded(toggle(expanded, id))}
                            >
                              {open ? '접기' : '펼치기'} · {row.members.length}
                            </button>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={6} className="py-0! pr-0! pl-0!">
                              {'key' in row ? (
                                <GroupEdit key={row.revision} group={row} apply={apply} />
                              ) : (
                                <Details
                                  key={
                                    String(showHidden) + row.members.map((m) => m.skillId).join(',')
                                  }
                                  row={row}
                                  hidden={hidden}
                                  showHidden={showHidden}
                                  checked={
                                    ids.has(id)
                                      ? visibleMembers(row, hidden, showHidden).map(
                                          (m) => m.skillId
                                        )
                                      : (memberChecks[id] ?? [])
                                  }
                                  setChecked={(next) => {
                                    setMemberChecks({ ...memberChecks, [id]: next })
                                    const all =
                                      next.length === visibleMembers(row, hidden, showHidden).length
                                    if (all !== ids.has(id))
                                      setSelected(
                                        all ? [...selected, id] : selected.filter((i) => i !== id)
                                      )
                                  }}
                                  apply={apply}
                                  inspect={inspect}
                                  selection={selection}
                                />
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
              {!rows.length && (
                <p className="py-10 text-center text-app-muted">
                  표시할 {grouped ? '묶음이' : '후보가'} 없습니다.
                </p>
              )}
            </div>
            {selection && (
              <DetailPanel
                key={selection}
                version={version}
                skillId={selection}
                open={openSections}
                setOpen={setOpenSections}
                split={split}
                close={() => inspect(undefined)}
              />
            )}
          </div>
        </fieldset>
      )}
    </section>
  )
}
