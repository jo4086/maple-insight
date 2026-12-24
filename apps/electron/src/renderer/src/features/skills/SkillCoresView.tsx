import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { CoreList, CoreRow, CoreTier } from '../../../../shared/skill-cores'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'
import { useVirtualRows, VirtualPad } from '../../shared/ui/table'

import { bondTitle, orderByBonds, useSkillBonds, type BondMark } from './bond-model'
import { BondStripe } from './BondStripe'
import { useSkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { useSkillMemos, type Memos } from './skill-memos'
import { InspectButtons } from './SkillCompareArea'
import { SkillInspectPanels } from './SkillInspectPanels'
import { SkillMemoInput } from './SkillMemoInput'
import type { SkillSourceSection as Section } from './source/skill-markup'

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

/** 표 한 행. 정보 보기·비교·검색이 바뀌어도 내용이 같은 행은 다시 그리지 않는다(1000행 이상). */
const CoreTableRow = memo(function CoreTableRow({
  row: r,
  bond,
  selected,
  status,
  memo,
  save,
  loaded
}: {
  row: CoreRow
  bond?: BondMark
  selected: boolean
  status?: string
  memo: string
  save: Memos['save']
  loaded: boolean
}): React.JSX.Element {
  return (
    <tr className={selected ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover'}>
      <td className="relative font-mono" title={bond ? bondTitle(bond) : undefined}>
        <BondStripe mark={bond} />
        {r.skillId}
      </td>
      <td className="font-semibold">{r.skillName || '(이름 없음)'}</td>
      <td>{r.jobId}</td>
      <td className="text-app-muted">{r.group}</td>
      <td className="truncate text-app-muted" title={r.source}>
        {r.source ?? ''}
      </td>
      <td className={r.invisible ? 'text-app-warning' : 'text-app-muted'}>
        {r.invisible ? 'True' : 'False'}
      </td>
      <td className="truncate text-app-muted" title={status}>
        {status ?? ''}
      </td>
      <td>
        <SkillMemoInput key={memo} skillId={r.skillId} memo={memo} save={save} disabled={!loaded} />
      </td>
      <td className="text-right">
        <InspectButtons skillId={r.skillId} />
      </td>
    </tr>
  )
})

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
  const inspectValue = useMemo(() => ({ selection, inspect, compare }), [selection, compare])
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
  // 검색은 입력보다 한 박자 늦게 걸러 입력창이 먼저 반응하게 한다.
  const q = useDeferredValue(query).trim().toLowerCase()
  const bonds = useSkillBonds(version)
  // 결합 띠: 5차는 강화 코어 탭, 6차는 직업별 6차 탭. 대표 아래 구성이 연달아 온다.
  const bondTab = tier === 'fifth' ? 'enhance' : 'job'
  const tierBonds = useMemo(
    () => (current?.id === bondTab ? bonds.filter((b) => b.tier === tier) : []),
    [bonds, current, bondTab, tier]
  )
  const memoValues = memos.values
  const { rows, marks } = useMemo(() => {
    const filtered =
      current?.rows.filter(
        (r) =>
          (!group || r.group === group) &&
          (!q ||
            [r.skillId, r.skillName, r.jobId, r.source ?? '', memoValues[r.skillId] ?? ''].some(
              (v) => v.toLowerCase().includes(q)
            ))
      ) ?? []
    return orderByBonds(filtered, (r) => r.skillId, tierBonds)
  }, [current, group, q, memoValues, tierBonds])
  // 1000행 넘는 표: 보이는 행만 그린다.
  const virtual = useVirtualRows(rows)

  function tab(id: string) {
    setParams(id === sections[0]?.id ? {} : { section: id })
    setGroup('')
    setQuery('')
  }

  return (
    <SkillInspectContext.Provider value={inspectValue}>
      <WorkspacePage
        title={TITLE[tier]}
        tabs={
          <PageTabs
            name={TITLE[tier] + ' 구분'}
            tabs={sections.map((s) => ({ id: s.id, label: s.label + ' ' + s.rows.length }))}
            active={current?.id}
            onSelect={tab}
          />
        }
        meta={version || '버전을 선택하세요.'}
      >
        {error && <p className="py-3 text-app-danger">{error}</p>}
        {memos.error && <p className="py-1 text-app-danger">{memos.error}</p>}
        {data && !data.jobsLoaded && (
          <p className="py-1 text-app-muted">
            직업 DB를 읽지 못해 직업 이름과 6차 jobID 없이 분류했습니다.
          </p>
        )}
        {current && (
          <>
            <div className="toolbar">
              <input
                aria-label="검색"
                placeholder="skillID · 이름 · 메모 검색"
                className="field-input w-64"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                aria-label="세부 구분"
                className="field-input"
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
              <div ref={virtual.scrollRef} className="overflow-auto [scrollbar-gutter:stable]">
                <table className="data-table min-w-[1392px]">
                  <thead>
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
                    <VirtualPad height={virtual.padTop} colSpan={9} />
                    {virtual.items.map((r) => (
                      <CoreTableRow
                        key={r.skillId}
                        row={r}
                        bond={marks.get(r.skillId)}
                        selected={selection === r.skillId}
                        status={status[r.skillId]}
                        memo={memos.values[r.skillId] ?? ''}
                        save={memos.save}
                        loaded={memos.loaded}
                      />
                    ))}
                    <VirtualPad height={virtual.padBottom} colSpan={9} />
                  </tbody>
                </table>
                {!rows.length && (
                  <p className="py-6 text-center text-app-muted">표시할 스킬이 없습니다.</p>
                )}
              </div>
              {selection && (
                <SkillInspectPanels
                  version={version}
                  selection={selection}
                  close={() => inspect(undefined)}
                  compare={compare}
                  split={split}
                  open={openSections}
                  setOpen={setOpenSections}
                />
              )}
            </div>
          </>
        )}
      </WorkspacePage>
    </SkillInspectContext.Provider>
  )
}
