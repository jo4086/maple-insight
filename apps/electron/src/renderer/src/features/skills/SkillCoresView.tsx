import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { CoreList, CoreTier } from '../../../../shared/skill-cores'

import { panelColumns, usePanelSplit } from './panel-split'
import { useSkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { useSkillMemos } from './skill-memos'
import { InspectButtons, SkillCompareArea } from './SkillCompareArea'
import { SkillMemoInput } from './SkillMemoInput'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'

const TITLE: Record<CoreTier, string> = { fifth: '5차 스킬', sixth: '6차 스킬' }

/** skillID → 스킬 묶음 화면에서의 상태(제외 사유, 묶음 이름, 단독). 바꾸는 버튼은 없다. */
function useGroupStatus() {
  const [status, setStatus] = useState<Record<string, string>>({})
  useEffect(() => {
    let active = true
    void window.api.listSkillGroups().then(
      ({ groups, hidden }) => {
        if (!active) return
        const next: Record<string, string> = {}
        for (const g of groups)
          for (const m of g.members)
            next[m.skillId] =
              (g.members.length === 1 ? '단독' : '묶음: ' + g.name) +
              (g.hidden ? ' · 숨김' + (g.hiddenReason ? '(' + g.hiddenReason + ')' : '') : '')
        for (const h of hidden) next[h.skillId] = h.reason || '제외'
        setStatus(next)
      },
      () => {}
    )
    return () => {
      active = false
    }
  }, [])
  return status
}

/**
 * 스킬 데이터 > 5차·6차 스킬. 코어 스킬을 jobID 규칙으로 나눠 보여 준다(조회·정보 보기·비교 보기·메모).
 * 분류는 버전 원본에서 매번 계산하고 DB에 저장하지 않는다.
 */
export function SkillCoresView({
  version,
  tier
}: {
  version: string
  tier: CoreTier
}): React.JSX.Element {
  const [data, setData] = useState<CoreList>()
  const [error, setError] = useState('')
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const status = useGroupStatus()
  const memos = useSkillMemos()
  const [selection, inspect] = useState<string>()
  const compare = useSkillCompare()
  const comparing = compare.entry(selection)
  const layout = !comparing ? 'single' : comparing.collapsed ? 'collapsed' : 'expanded'
  const split = usePanelSplit(layout)
  const [openSections, setOpenSections] = useState<Section[]>([])

  useEffect(() => {
    if (!version) return
    let active = true
    window.api.listSkillCores(version, tier).then(
      (result) => active && setData(result),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [version, tier])

  const sections = data?.sections ?? []
  const current = sections.find((s) => s.id === params.get('section')) ?? sections[0]
  const groups = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of current?.rows ?? []) counts.set(r.group, (counts.get(r.group) ?? 0) + 1)
    return [...counts]
  }, [current])
  const q = query.trim().toLowerCase()
  const rows =
    current?.rows.filter(
      (r) =>
        (!group || r.group === group) &&
        (!q ||
          [r.skillId, r.skillName, r.jobId, r.source ?? '', memos.values[r.skillId] ?? ''].some(
            (v) => v.toLowerCase().includes(q)
          ))
    ) ?? []

  function tab(id: string) {
    setParams(id === sections[0]?.id ? {} : { section: id })
    setGroup('')
    setQuery('')
  }

  return (
    <SkillInspectContext.Provider value={{ selection, inspect, compare }}>
      <section className="relative flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
        <div className="flex items-end gap-1 border-b border-app-border-strong pt-2">
          <h2 className="mr-6 self-center pb-2 text-[18px] font-bold">{TITLE[tier]}</h2>
          <div role="tablist" aria-label={TITLE[tier] + ' 구분'} className="flex items-end gap-1">
            {sections.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={s.id === current?.id}
                className="-mb-px h-9 shrink-0 rounded-t-md border border-app-border-strong bg-app-surface-2 px-4 text-app-muted hover:text-app-text aria-selected:h-10 aria-selected:border-t-2 aria-selected:border-t-app-accent aria-selected:border-b-app-bg aria-selected:bg-app-bg aria-selected:font-bold aria-selected:text-app-accent"
                onClick={() => tab(s.id)}
              >
                {s.label} {s.rows.length}
              </button>
            ))}
          </div>
          <span className="ml-auto self-center pb-2 text-app-muted">
            {version || '버전을 선택하세요.'}
          </span>
        </div>
        {error && <p className="py-3 text-app-danger">{error}</p>}
        {memos.error && <p className="py-1 text-app-danger">{memos.error}</p>}
        {data && !data.jobsLoaded && (
          <p className="py-1 text-app-muted">
            직업 DB를 읽지 못해 직업 이름과 6차 jobID 없이 분류했습니다.
          </p>
        )}
        {current && (
          <>
            <div className="flex items-center gap-3 py-4">
              <input
                aria-label="검색"
                placeholder="skillID · 이름 · 메모 검색"
                className="h-9 w-64 rounded-md border border-app-border-strong bg-app-surface px-3"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                aria-label="세부 구분"
                className="h-9 rounded-md border border-app-border-strong bg-app-surface px-2"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
              >
                <option value="">전체 {current.rows.length}</option>
                {groups.map(([g, n]) => (
                  <option key={g} value={g}>
                    {g} {n}
                  </option>
                ))}
              </select>
              <span className="text-app-muted">{rows.length}개</span>
            </div>
            <div
              ref={split.gridRef}
              className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
              style={{
                gridTemplateColumns: !selection
                  ? 'minmax(0,1fr)'
                  : panelColumns(split.width, layout)
              }}
            >
              <div className="overflow-auto [scrollbar-gutter:stable]">
                <table className="w-full min-w-[1392px] table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
                  <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
                    <tr>
                      <th className="w-28">skillID</th>
                      <th className="w-60">스킬 이름</th>
                      <th className="w-20">jobID</th>
                      <th className="w-28">세부 구분</th>
                      <th className="w-40">{current.id === 'enhance' ? '대상 직업' : ''}</th>
                      <th className="w-20">invisible</th>
                      <th className="w-40">상태</th>
                      <th className="w-40">메모</th>
                      <th className="w-72" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr
                        key={r.skillId}
                        className={
                          'border-b border-app-border ' +
                          (selection === r.skillId
                            ? 'bg-app-accent-bg'
                            : 'hover:bg-app-surface-hover')
                        }
                      >
                        <td className="font-mono">{r.skillId}</td>
                        <td className="font-semibold">{r.skillName || '(이름 없음)'}</td>
                        <td>{r.jobId}</td>
                        <td className="text-app-muted">{r.group}</td>
                        <td className="truncate text-app-muted" title={r.source}>
                          {r.source ?? ''}
                        </td>
                        <td className={r.invisible ? 'text-app-warning' : 'text-app-muted'}>
                          {r.invisible ? 'True' : 'False'}
                        </td>
                        <td className="truncate text-app-muted" title={status[r.skillId]}>
                          {status[r.skillId] ?? ''}
                        </td>
                        <td>
                          <SkillMemoInput
                            key={memos.values[r.skillId] ?? ''}
                            skillId={r.skillId}
                            memo={memos.values[r.skillId] ?? ''}
                            save={memos.save}
                            disabled={!memos.loaded}
                          />
                        </td>
                        <td className="text-right">
                          <InspectButtons skillId={r.skillId} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && (
                  <p className="py-6 text-center text-app-muted">표시할 스킬이 없습니다.</p>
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
          </>
        )}
      </section>
    </SkillInspectContext.Provider>
  )
}
