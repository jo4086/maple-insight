import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { CoreList, CoreRow, CoreTier } from '../../../../shared/skill-cores'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'
import { Select } from '../../shared/ui/select'
import { useVirtualRows, VirtualPad } from '../../shared/ui/table'

import { useSkillBondData } from './bond-model'
import { CoreCandidates } from './CoreCandidates'
import { reviewParts } from './review-parts'
import { ReviewParts } from './ReviewParts'
import { useSkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { useSkillMemos, type Memos } from './skill-memos'
import { InspectButtons } from './SkillCompareArea'
import { SkillIcon } from './SkillIcon'
import { SkillInspectPanels } from './SkillInspectPanels'
import { SkillMemoInput } from './SkillMemoInput'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { useSkillIcons } from './use-skill-icons'

const TIERS: [CoreTier, string][] = [
  ['fifth', '5차'],
  ['sixth', '6차']
]
const CANDIDATES = 'candidates'
/** 추론이 확신하지 못한 부속(아이콘만 다름 등)을 보는 탭 */
const REVIEW = 'review'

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
  icon,
  selected,
  status,
  memo,
  save,
  loaded
}: {
  row: CoreRow
  icon: string | null
  selected: boolean
  status?: string
  memo: string
  save: Memos['save']
  loaded: boolean
}): React.JSX.Element {
  return (
    <tr className={selected ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover'}>
      <td>
        <SkillIcon src={icon} />
      </td>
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
 * 스킬 데이터 > 코어 점검(5차 · 6차 스킬 페이지를 합침, 2026-12-24).
 * - 미배정 후보: 직업군 코어 중 직업에 배정 안 된 스킬을 골라 직업에 추가(DB).
 * - 5차 · 6차 코어 전체 표: 직업에 매이지 않은 코어를 jobID 규칙으로 나눠 보여 준다(조회 · 정보 보기 · 비교 · 메모).
 *   직업별 코어 · 결합 · 부속은 스킬 목록에서 본다. 분류는 버전 원본에서 매번 계산한다.
 */
export function SkillCoresView({ version }: { version: string }): React.JSX.Element {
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
    Promise.all(TIERS.map(([tier]) => window.api.listSkillCores(version, tier))).then(
      (lists) =>
        active &&
        setData({
          // 5차 · 6차 구분을 한 줄 탭으로: id에 차수를 붙인다(fifth-enhance).
          sections: lists.flatMap((list, i) =>
            list.sections.map((s) => ({
              ...s,
              id: TIERS[i][0] + '-' + s.id,
              label: TIERS[i][1] + ' ' + s.label
            }))
          ),
          jobsLoaded: lists.every((list) => list.jobsLoaded)
        }),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [version])

  const sections = data?.sections ?? []
  const section = params.get('section') ?? CANDIDATES
  const current = sections.find((s) => s.id === section)
  const reviewCount = reviewParts(useSkillBondData(version).sixthParts).length
  const groups = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of current?.rows ?? []) counts.set(r.group, (counts.get(r.group) ?? 0) + 1)
    return [...counts]
  }, [current])
  // 검색은 입력보다 한 박자 늦게 걸러 입력창이 먼저 반응하게 한다.
  const q = useDeferredValue(query).trim().toLowerCase()
  const memoValues = memos.values
  // 결합 · 부속은 스킬 목록에서 본다. 여기는 직업에 매이지 않은 코어 전체 표(2026-12-24).
  const rows = useMemo(
    () =>
      current?.rows.filter(
        (r) =>
          (!group || r.group === group) &&
          (!q ||
            [r.skillId, r.skillName, r.jobId, r.source ?? '', memoValues[r.skillId] ?? ''].some(
              (v) => v.toLowerCase().includes(q)
            ))
      ) ?? [],
    [current, group, q, memoValues]
  )
  // 1000행 넘는 표: 보이는 행만 그린다.
  const virtual = useVirtualRows(rows)
  const icons = useSkillIcons(
    version,
    virtual.items.map((r) => ({ jobId: r.jobId, skillId: r.skillId }))
  )

  // 오른쪽 정보 · 비교 패널(코어 표와 확인 필요 표가 같이 쓴다)
  const panels = selection && (
    <SkillInspectPanels
      version={version}
      selection={selection}
      close={() => inspect(undefined)}
      compare={compare}
      split={split}
      open={openSections}
      setOpen={setOpenSections}
    />
  )
  const gridStyle = {
    gridTemplateColumns: !selection ? 'minmax(0,1fr)' : panelColumns(split.width, layout)
  }

  function tab(id: string) {
    setParams(id === CANDIDATES ? {} : { section: id })
    setGroup('')
    setQuery('')
  }

  return (
    <SkillInspectContext.Provider value={inspectValue}>
      <WorkspacePage
        title="코어 점검"
        tabs={
          <PageTabs
            name="코어 점검 구분"
            tabs={[
              { id: CANDIDATES, label: '미배정 후보' },
              { id: REVIEW, label: '확인 필요 ' + reviewCount },
              ...sections.map((s) => ({ id: s.id, label: s.label + ' ' + s.rows.length }))
            ]}
            active={section === REVIEW ? REVIEW : (current?.id ?? CANDIDATES)}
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
        {section === REVIEW && (
          <div
            ref={split.gridRef}
            className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
            style={gridStyle}
          >
            <div className="overflow-auto [scrollbar-gutter:stable]">
              <ReviewParts version={version} />
            </div>
            {panels}
          </div>
        )}
        {!current && section !== REVIEW && <CoreCandidates version={version} />}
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
              <Select
                aria-label="세부 구분"
                value={group}
                onChange={setGroup}
                options={[
                  { value: '', label: `전체 ${current.rows.length}` },
                  ...groups.map(([g, n]) => ({ value: g, label: `${g} ${n}` }))
                ]}
              />
              <span className="text-app-muted">{rows.length}개</span>
            </div>
            <div
              ref={split.gridRef}
              className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
              style={gridStyle}
            >
              <div ref={virtual.scrollRef} className="overflow-auto [scrollbar-gutter:stable]">
                <table className="data-table min-w-[1448px]">
                  <thead>
                    <tr>
                      <th className="w-16 text-center whitespace-nowrap">아이콘</th>
                      <th className="w-28">skillID</th>
                      <th className="w-60">스킬 이름</th>
                      <th className="w-20">jobID</th>
                      <th className="w-28">세부 구분</th>
                      <th className="w-40">{current.id === 'fifth-enhance' ? '대상 직업' : ''}</th>
                      <th className="w-20">invisible</th>
                      <th className="w-40">상태</th>
                      <th className="w-40">메모</th>
                      <th className="w-72" />
                    </tr>
                  </thead>
                  <tbody>
                    <VirtualPad height={virtual.padTop} colSpan={10} />
                    {virtual.items.map((r) => (
                      <CoreTableRow
                        key={r.skillId}
                        row={r}
                        icon={icons[r.skillId] ?? null}
                        selected={selection === r.skillId}
                        status={status[r.skillId]}
                        memo={memos.values[r.skillId] ?? ''}
                        save={memos.save}
                        loaded={memos.loaded}
                      />
                    ))}
                    <VirtualPad height={virtual.padBottom} colSpan={10} />
                  </tbody>
                </table>
                {!rows.length && (
                  <p className="py-6 text-center text-app-muted">표시할 스킬이 없습니다.</p>
                )}
              </div>
              {panels}
            </div>
          </>
        )}
      </WorkspacePage>
    </SkillInspectContext.Provider>
  )
}
