import { Fragment, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  target,
  type Candidate,
  type CandidateMember,
  type LinkSkill,
  type GroupAction,
  type MemberInfo,
  type SkillGroup
} from '../../../../shared/skill-groups'
import { selectingText } from '../../shared/lib/text-selection'

import { createAction, memberAction, simpleCandidates, singleAction } from './group-model'
import { LinkSkillTable } from './LinkSkillTable'
import { panelColumns, usePanelSplit } from './panel-split'
import { useSkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { useSkillMemos, type Memos } from './skill-memos'
import { InspectButtons, SkillCompareArea } from './SkillCompareArea'
import { SkillMemoInput } from './SkillMemoInput'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'
import { useSkillGroups } from './useSkillGroups'

type View = 'candidates' | 'groups' | 'singles' | 'excluded' | 'links'
const views: [View, string][] = [
  ['candidates', '후보'],
  ['groups', '묶음'],
  ['singles', '단독'],
  ['excluded', '제외'],
  ['links', '링크']
]
/** 더미·미사용처럼 묶지 않고 숨길 스킬. 묶음 밖 개별 숨김(HiddenSkill)으로 저장한다. */
function excludeAction(members: CandidateMember[]): GroupAction {
  return {
    changes: {
      hideSkills: members.map(({ skillId, skillName, jobId }) => ({
        skillId,
        skillName,
        jobId,
        reason: '제외'
      }))
    }
  }
}
const labels = { copy: '복사본', same: '같은 공식', diff: '공식 여러 종' }
const input = 'h-9 rounded-md border border-app-border-strong bg-app-input px-3'
const bar = 'flex flex-wrap items-center gap-3 border-b border-app-border py-3'
function GroupEdit({
  group,
  apply,
  info,
  hidden,
  memos
}: {
  group: SkillGroup
  apply: (action: GroupAction) => void
  info?: Record<string, MemberInfo>
  hidden: boolean
  memos: Memos
}): React.JSX.Element {
  const [name, setName] = useState(group.name)
  const [id, setId] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const ref = target(group)
  const picked = group.members.filter((m) => checked.includes(m.skillId))
  const all = picked.length === group.members.length
  const single = group.members.length === 1
  const cols =
    'grid grid-cols-[36px_24px_96px_minmax(120px,1fr)_minmax(120px,1fr)_72px_minmax(40px,1fr)_288px] items-center gap-2'
  return (
    <div data-members className="border border-r-0 border-app-border-strong bg-app-bg">
      <div className={bar + ' px-2'}>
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
        <button
          className="action-secondary ml-auto"
          onClick={() =>
            apply({ changes: group.hidden ? { showGroups: [ref] } : { hideGroups: [ref] } })
          }
        >
          {group.hidden ? '묶음 보이기' : '묶음 숨기기'}
        </button>
      </div>
      {memos.error && <p className="px-2 py-1 text-app-danger">{memos.error}</p>}
      <div className={cols + ' h-8 border-b border-app-border pl-2 text-caption text-app-muted'}>
        <span>No</span>
        <input
          type="checkbox"
          aria-label={group.name + ' 구성 전체 선택'}
          checked={all}
          onChange={(e) => setChecked(e.target.checked ? group.members.map((m) => m.skillId) : [])}
        />
        <span>skillID</span>
        <span>스킬 이름</span>
        <span>jobID · 직업</span>
        <span>invisible</span>
        <span>메모</span>
        <div
          data-member-actions
          className="flex justify-end gap-1 pr-2 [&_button]:whitespace-nowrap [&_button]:border [&_button]:border-app-border [&_button]:px-2 [&_button]:py-0.5 [&_button]:font-bold [&_button]:text-app-accent [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40 [&_button:not(:disabled)]:hover:bg-app-surface-hover"
        >
          <button
            disabled={!picked.length}
            title="체크한 스킬을 묶음에서 빼 후보로 되돌립니다"
            onClick={() => apply(memberAction(group, picked, 'release'))}
          >
            빼기
          </button>
          <button
            disabled={picked.length < 2 || all}
            title="체크한 스킬을 빼서 새 묶음으로 만듭니다"
            onClick={() => apply(memberAction(group, picked, 'split'))}
          >
            새 묶음
          </button>
          <button
            disabled={!picked.length || single}
            title="체크한 스킬을 빼서 하나씩 단독으로 확정합니다"
            onClick={() => apply(memberAction(group, picked, 'single'))}
          >
            단독
          </button>
          <button
            disabled={!picked.length}
            title="체크한 스킬을 빼서 묶지 않고 숨깁니다(제외 탭에서 되돌림)"
            onClick={() => apply(memberAction(group, picked, 'exclude'))}
          >
            제외
          </button>
        </div>
      </div>
      {group.members.map((m, i) => {
        const meta = info?.[m.skillId]
        return (
          <div
            data-selectable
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
            <span className="truncate">{m.skillName}</span>
            <span className="truncate">
              {m.jobId} · {meta?.jobName || '직업명 없음'} {hidden && ' (숨김)'}
            </span>
            <span className={meta?.invisible ? 'text-app-warning' : 'text-app-muted'}>
              {meta ? (meta.invisible ? 'True' : 'False') : '-'}
            </span>
            <SkillMemoInput
              key={memos.values[m.skillId] ?? ''}
              skillId={m.skillId}
              memo={memos.values[m.skillId] ?? ''}
              save={memos.save}
              disabled={!memos.loaded}
            />
            <InspectButtons skillId={m.skillId} />
          </div>
        )
      })}
    </div>
  )
}
function toggle(items: string[], key: string) {
  return items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
}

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
  memos
}: {
  row: Candidate
  hidden: Set<string>
  showHidden: boolean
  checked: string[]
  setChecked: (ids: string[]) => void
  apply: (action: GroupAction) => void
  memos: Memos
}): React.JSX.Element {
  const visible = visibleMembers(row, hidden, showHidden)
  const members = visible.filter((m) => checked.includes(m.skillId))
  function submit(hide: boolean) {
    if (members.length >= 2) apply(createAction([{ ...row, members }], hide))
  }
  function single() {
    if (members.length) apply(singleAction([{ ...row, members }]))
  }
  function exclude() {
    if (members.length) apply(excludeAction(members))
  }
  if (!visible.length)
    return <p className="py-2 text-app-muted">모든 구성 스킬이 숨겨져 있습니다.</p>
  const cols =
    'grid grid-cols-[36px_24px_96px_minmax(120px,1fr)_72px_minmax(40px,1fr)_288px] items-center gap-2'
  return (
    <div data-members className="border border-r-0 border-app-border-strong bg-app-bg">
      {memos.error && <p className="px-2 py-1 text-app-danger">{memos.error}</p>}
      <div className={cols + ' h-8 border-b border-app-border pl-2 text-caption text-app-muted'}>
        <span>No</span>
        <span />
        <span>skillID</span>
        <span>jobID · 직업</span>
        <span>invisible</span>
        <span>메모</span>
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
          <button
            disabled={!members.length}
            title="체크한 스킬을 하나씩 단독으로 확정합니다"
            onClick={single}
          >
            단독
          </button>
          <button
            disabled={!members.length}
            title="더미·미사용 스킬을 묶지 않고 숨깁니다(제외 탭에서 되돌림)"
            onClick={exclude}
          >
            제외
          </button>
        </div>
      </div>
      {visible.map((m, i) => (
        <div
          data-selectable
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
          <SkillMemoInput
            key={memos.values[m.skillId] ?? ''}
            skillId={m.skillId}
            memo={memos.values[m.skillId] ?? ''}
            save={memos.save}
            disabled={!memos.loaded}
          />
          <InspectButtons skillId={m.skillId} />
        </div>
      ))}
    </div>
  )
}

export function SkillGroupsView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const focus = params.get('group')
  // 후보 | 묶음(구성 2개 이상) | 단독(구성 1개, 묶지 않기로 확정한 스킬) | 제외(묶음 밖 개별 숨김)
  const param = params.get('view')
  const view: View = focus
    ? 'groups'
    : (views.find(([value]) => value === param && value !== 'candidates')?.[0] ?? 'candidates')
  const grouped = view !== 'candidates'
  const excludedView = view === 'excluded'
  const linksView = view === 'links'
  const memos = useSkillMemos()
  const [links, setLinks] = useState<LinkSkill[]>()
  const [linkError, setLinkError] = useState('')
  useEffect(() => {
    let active = true
    void window.api.listLinkSkills().then(
      (value) => active && setLinks(value),
      (e: unknown) => active && setLinkError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [])
  // 정식 등록 직업의 1~3차 스킬은 직업마다 계산이 달라 후보에서 기본으로 뺀다.
  const [excludeLowStages, setExcludeLowStages] = useState(true)
  const { data, busy, status, run } = useSkillGroups(version, !grouped, excludeLowStages)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string[]>([])
  const [showHidden, setShowHidden] = useState(!!focus)
  // 「숨긴 항목만 보기」가 켜지면 「숨김 항목 보기」와 상관없이 숨긴 묶음만 보인다.
  const [onlyHidden, setOnlyHidden] = useState(false)
  const hidden = new Set(data?.hidden.map((m) => m.skillId))
  const [selection, inspect] = useState<string>()
  // 비교 탭은 메인(정보 보기) skillID에 딸리고 앱을 다시 켜도 남는다.
  const compare = useSkillCompare()
  const comparing = compare.entry(selection)
  const layout = !comparing ? 'single' : comparing.collapsed ? 'collapsed' : 'expanded'
  const split = usePanelSplit(layout)
  const [openSections, setOpenSections] = useState<Section[]>([])
  const [memberChecks, setMemberChecks] = useState<Record<string, string[]>>({})
  // 체크박스를 누른 채 아래·위로 끌면 지나간 행을 같은 상태(체크 또는 해제)로 맞춘다.
  const drag = useRef<boolean | null>(null)
  useEffect(() => {
    const end = () => (drag.current = null)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])
  function setRow(id: string, on: boolean) {
    setSelected((prev) =>
      on ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((i) => i !== id)
    )
    setMemberChecks((prev) => ({ ...prev, [id]: [] }))
  }
  function clearSelection() {
    setSelected([])
    setMemberChecks({})
  }
  const matches = (row: Candidate | SkillGroup) =>
    row.name.toLowerCase().includes(query.trim().toLowerCase())
  const candidates =
    data?.candidates.filter(
      (r) =>
        matches(r) && (!kind || r.kind === kind) && visibleMembers(r, hidden, showHidden).length > 0
    ) ?? []
  const q = query.trim().toLowerCase()
  const shownLinks =
    links?.filter((l) =>
      [l.name, l.job, l.jobGroup, ...l.members.map((m) => m.skillId)].some((v) =>
        v.toLowerCase().includes(q)
      )
    ) ?? []
  const excluded =
    data?.hidden.filter((m) =>
      (m.skillName + ' ' + m.skillId).toLowerCase().includes(query.trim().toLowerCase())
    ) ?? []
  const groups =
    data?.groups.filter(
      (g) =>
        matches(g) &&
        (onlyHidden ? g.hidden : showHidden || !g.hidden) &&
        (focus ? g.key === focus : (view === 'singles') === (g.members.length === 1))
    ) ?? []
  const rows = grouped ? groups : candidates
  const ids = new Set(selected)
  const picked = groups.filter((g) => ids.has(g.key))
  const choices = candidates.filter((r) => ids.has(r.name))
  const released = excluded.filter((m) => ids.has(m.skillId))
  const count = excludedView ? released.length : grouped ? picked.length : choices.length
  function apply(action: GroupAction) {
    clearSelection()
    inspect(undefined)
    void run(action)
  }
  function tab(next: View) {
    inspect(undefined)
    setParams(next === 'candidates' ? {} : { view: next })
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
    <SkillInspectContext.Provider value={{ selection, inspect, compare }}>
      <section className="relative flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
        <div className="flex items-end gap-1 border-b border-app-border-strong pt-2">
          <h2 className="mr-6 self-center pb-2 text-[18px] font-bold">스킬 묶음</h2>
          <div role="tablist" aria-label="스킬 묶음 보기" className="flex items-end gap-1">
            {views.map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={view === value}
                className="-mb-px h-9 w-28 shrink-0 rounded-t-md border border-app-border-strong bg-app-surface-2 text-app-muted hover:text-app-text aria-selected:h-10 aria-selected:border-t-2 aria-selected:border-t-app-accent aria-selected:border-b-app-bg aria-selected:bg-app-bg aria-selected:font-bold aria-selected:text-app-accent"
                onClick={() => tab(value)}
              >
                {label}{' '}
                {value === 'candidates'
                  ? !grouped && data?.candidates.length
                  : value === 'links'
                    ? links?.length
                    : value === 'excluded'
                      ? data?.hidden.length
                      : data?.groups.filter(
                          (g) => (value === 'singles') === (g.members.length === 1)
                        ).length}
              </button>
            ))}
          </div>
          <span className="ml-auto self-center pb-2 text-app-muted">
            {version || '버전을 선택하세요.'}
          </span>
        </div>
        {status}
        {data && (
          <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className={bar}>
              {focus && (
                <button className="action-secondary" onClick={() => tab('groups')}>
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
              <label
                className={'flex items-center gap-2' + (excludedView || linksView ? ' hidden' : '')}
              >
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
              {!grouped && (
                <label
                  className="flex items-center gap-2"
                  title={
                    data?.excludedJobCount
                      ? '정식 등록 직업의 1~3차 jobID ' +
                        data.excludedJobCount +
                        '개를 후보에서 뺍니다'
                      : undefined
                  }
                >
                  <input
                    type="checkbox"
                    checked={excludeLowStages}
                    onChange={(e) => {
                      setExcludeLowStages(e.target.checked)
                      clearSelection()
                      inspect(undefined)
                    }}
                  />
                  1~3차 제외
                </label>
              )}
              {grouped && !excludedView && !linksView && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={onlyHidden}
                    onChange={(e) => {
                      setOnlyHidden(e.target.checked)
                      clearSelection()
                      inspect(undefined)
                    }}
                  />
                  숨긴 항목만 보기
                </label>
              )}
              <span className="text-app-muted">
                {linksView ? shownLinks.length : excludedView ? excluded.length : rows.length}개
              </span>
              {linksView && (
                <span className="text-app-muted">
                  본인용: 보유 직업 0차 jobID(접속 시 적용) · 링크용: 80만번대 jobID(넘겨받을 때
                  적용)
                </span>
              )}
              <fieldset
                hidden={linksView}
                className="ml-auto flex items-center gap-2 disabled:[&_button]:cursor-not-allowed disabled:[&_button]:opacity-40"
                disabled={!count}
              >
                <strong>선택 {count}개</strong>
                {excludedView ? (
                  <button
                    className="action-secondary"
                    onClick={() =>
                      apply({ changes: { showSkills: released.map((m) => m.skillId) } })
                    }
                  >
                    제외 해제
                  </button>
                ) : grouped ? (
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
                        if (
                          window.confirm(
                            view === 'singles'
                              ? count + '개 스킬의 단독 확정을 풀고 후보로 되돌릴까요?'
                              : count + '개 묶음을 해체할까요?'
                          )
                        )
                          apply({ changes: { delete: picked.map(target) } })
                      }}
                    >
                      {view === 'singles' ? '단독 해제' : '해체'}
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
                    <button
                      className="action-secondary"
                      title="고른 후보의 스킬을 하나씩 단독으로 확정합니다"
                      onClick={() => apply(singleAction(choices))}
                    >
                      단독
                    </button>
                    <button
                      className="action-secondary"
                      title="고른 후보의 보이는 스킬을 묶지 않고 숨깁니다"
                      onClick={() =>
                        apply(
                          excludeAction(
                            choices.flatMap((r) => visibleMembers(r, hidden, showHidden))
                          )
                        )
                      }
                    >
                      제외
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
                // 손잡이는 표 | 메인 패널 사이 하나. 패널 한 칸 폭은 정보 보기·비교 펼침·접힘에서 같다.
                gridTemplateColumns: !selection
                  ? 'minmax(0,1fr)'
                  : panelColumns(split.width, layout)
              }}
            >
              <div className="overflow-auto [scrollbar-gutter:stable]">
                {linksView ? (
                  <>
                    {linkError && <p className="py-4 text-app-danger">{linkError}</p>}
                    <LinkSkillTable links={shownLinks} />
                  </>
                ) : excludedView ? (
                  <table className="w-full min-w-[780px] table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
                    <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
                      <tr>
                        <th className="w-12 align-middle">
                          <input
                            type="checkbox"
                            className="block"
                            aria-label="제외 전체 선택"
                            checked={!!excluded.length && count === excluded.length}
                            onChange={(e) =>
                              setSelected(e.target.checked ? excluded.map((m) => m.skillId) : [])
                            }
                          />
                        </th>
                        <th className="w-32">skillID</th>
                        <th>스킬 이름</th>
                        <th className="w-32">jobID</th>
                        <th>사유</th>
                        <th className="w-72" />
                      </tr>
                    </thead>
                    <tbody>
                      {excluded.map((m) => (
                        <tr
                          key={m.skillId}
                          onPointerEnter={() => {
                            if (drag.current !== null) setRow(m.skillId, drag.current)
                          }}
                          className={
                            'border-b border-app-border ' +
                            (ids.has(m.skillId) ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover')
                          }
                        >
                          <td className="align-middle">
                            <input
                              type="checkbox"
                              className="block"
                              aria-label={m.skillId + ' 선택'}
                              checked={ids.has(m.skillId)}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return
                                e.preventDefault()
                                drag.current = !ids.has(m.skillId)
                                setRow(m.skillId, drag.current)
                              }}
                              onClick={(e) => {
                                if (e.detail === 0) setRow(m.skillId, !ids.has(m.skillId))
                                else e.preventDefault()
                              }}
                              onChange={() => {}}
                            />
                          </td>
                          <td className="font-mono">{m.skillId}</td>
                          <td className="font-semibold">{m.skillName}</td>
                          <td>{m.jobId}</td>
                          <td className="text-app-muted">{m.reason || '-'}</td>
                          <td className="text-right">
                            <InspectButtons skillId={m.skillId} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <>
                    <table className="w-full min-w-[780px] table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
                      <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
                        <tr>
                          <th className="w-12 align-middle">
                            <input
                              type="checkbox"
                              className="block"
                              aria-label="검색 결과 전체 선택"
                              checked={!!rows.length && count === rows.length}
                              onChange={(e) =>
                                setSelected(
                                  e.target.checked
                                    ? rows.map((r) => ('key' in r ? r.key : r.name))
                                    : []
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
                                onPointerEnter={() => {
                                  if (drag.current !== null) setRow(id, drag.current)
                                }}
                                onClick={(e) => {
                                  if (
                                    !busy &&
                                    !selectingText() &&
                                    !(e.target as Element).closest('input,button,a,label')
                                  )
                                    setExpanded(toggle(expanded, id))
                                }}
                                className={
                                  'cursor-pointer border-b border-app-border ' +
                                  (open || ids.has(id)
                                    ? 'bg-app-accent-bg'
                                    : 'hover:bg-app-surface-hover')
                                }
                              >
                                <td className="align-middle">
                                  <input
                                    type="checkbox"
                                    className="block"
                                    aria-label={row.name + ' 선택'}
                                    checked={ids.has(id)}
                                    onPointerDown={(e) => {
                                      if (e.button !== 0) return
                                      e.preventDefault()
                                      drag.current = !ids.has(id)
                                      setRow(id, drag.current)
                                    }}
                                    onClick={(e) => {
                                      // 마우스는 pointerdown에서 처리했다. 키보드(Space)만 여기서 바꾼다.
                                      if (e.detail === 0) setRow(id, !ids.has(id))
                                      else e.preventDefault()
                                    }}
                                    onChange={() => {}}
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
                                      {Math.round((100 * row.invisibleCount) / row.members.length)}%
                                      ({row.invisibleCount}/{row.members.length})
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
                                      <GroupEdit
                                        key={row.revision}
                                        group={row}
                                        apply={apply}
                                        info={data.memberInfo}
                                        hidden={row.hidden}
                                        memos={memos}
                                      />
                                    ) : (
                                      <Details
                                        key={
                                          String(showHidden) +
                                          row.members.map((m) => m.skillId).join(',')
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
                                            next.length ===
                                            visibleMembers(row, hidden, showHidden).length
                                          if (all !== ids.has(id))
                                            setSelected(
                                              all
                                                ? [...selected, id]
                                                : selected.filter((i) => i !== id)
                                            )
                                        }}
                                        apply={apply}
                                        memos={memos}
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
                        표시할 {view === 'singles' ? '단독 스킬이' : grouped ? '묶음이' : '후보가'}{' '}
                        없습니다.
                      </p>
                    )}
                  </>
                )}
                {excludedView && !excluded.length && (
                  <p className="py-10 text-center text-app-muted">제외한 스킬이 없습니다.</p>
                )}
              </div>
              {selection && (
                <div
                  className="grid min-h-0 min-w-0"
                  style={{
                    gridTemplateColumns: !comparing
                      ? 'minmax(0,1fr)'
                      : comparing.collapsed
                        ? 'minmax(0,1fr) 32px'
                        : 'repeat(2,minmax(0,1fr))'
                  }}
                >
                  <SkillSourcePanel
                    key={selection}
                    version={version}
                    skillId={selection}
                    open={openSections}
                    setOpen={setOpenSections}
                    split={split}
                    close={() => inspect(undefined)}
                  />
                  <SkillCompareArea
                    main={selection}
                    version={version}
                    compare={compare}
                    open={openSections}
                    setOpen={setOpenSections}
                  />
                </div>
              )}
            </div>
          </fieldset>
        )}
      </section>
    </SkillInspectContext.Provider>
  )
}
