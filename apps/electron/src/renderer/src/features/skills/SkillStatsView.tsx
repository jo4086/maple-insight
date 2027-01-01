import { Fragment, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { List } from 'lucide-react'

import type { JobGroup, SkillJobList } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import type { StatId } from '../../../../shared/skill-stat-phrases'
import { statPhrases } from '../../../../shared/skill-stat-phrases'
import {
  overwrittenStats,
  passiveTotals,
  type SkillStatEntry,
  type SkillType
} from '../../../../shared/skill-stats'
import { getErrorMessage } from '../../shared/lib/error-message'
import { selectingText } from '../../shared/lib/text-selection'
import { PageTabs } from '../../shared/ui/page'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'
import { Select } from '../../shared/ui/select'
import { viewPaths } from '../../routes/paths'

import { orderByBonds, withLinks } from './bond-model'
import { filterSkills } from './group-model'
import { SkillAttackTable } from './SkillAttackTable'
import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillJobSidebar } from './SkillJobSidebar'
import { parseSkillMarkup } from './source/skill-markup'
import { useSkillIcons } from './use-skill-icons'
import { readHyperPicks } from './hyper-picks'
import { listParamsFor, statsMemory } from './view-memory'

const noVars = new Set<string>()

type Row = SkillSummary & SkillStatEntry & { stage: number }
/** 하이퍼 패시브 구분(4차 뒤). 스킬 목록 하이퍼 탭에서 투자한 것만 들어온다. */
const HYPER_STAGE = 4.5
const stageName = (stage: number) => (stage === HYPER_STAGE ? '하이퍼 패시브' : stage + '차')
const short = {
  상시: '',
  조건부: '조건',
  스택: '스택',
  버프: '버프',
  '스킬 종속': '종속',
  '확인 필요': '확인'
}
// 행 배경: 패시브 · 액티브 · 혼합(액티브 + [패시브 효과])
const typeTone: Record<SkillType, string> = {
  패시브: 'bg-app-accent-bg/45',
  액티브: 'bg-app-info-bg/60',
  혼합: 'bg-app-warning-bg/70'
}
type AttackFilter = 'all' | 'attack' | 'other'
const attackFilters: { value: AttackFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'attack', label: '공격 스킬' },
  { value: 'other', label: '공격 스킬 외' }
]

async function loadRows(version: string, group: JobGroup): Promise<Row[]> {
  const stages = new Map(
    group.advancements.filter((a) => a.stage >= 1 && a.stage <= 4).map((a) => [a.jobId, a.stage])
  )
  if (!stages.size) return []
  const [skills, groups, bonds] = await Promise.all([
    window.api.listSkillData({ version, jobIds: [...stages.keys()] }),
    window.api.listSkillGroups(version, { candidates: false, members: false }),
    window.api.listSkillBonds(version)
  ])
  const hidden = new Set([...groups.hidden.map((s) => s.skillId), ...(bonds.dummies ?? [])])
  const picks = new Set(readHyperPicks(group.classKey))
  const visible = filterSkills(
    skills.filter(
      (s) => (!s.hyper || (s.hyper === 1 && picks.has(s.skillId))) && stages.has(s.jobId)
    ),
    hidden,
    false,
    true,
    false
  ).filteredSkills
  if (!visible.length) return []
  const stats = await window.api.listSkillStats({
    version,
    skillIds: visible.map((s) => s.skillId)
  })
  const links = (bonds.links ?? []).filter((link) => link.job === group.classKey)
  const ordered = orderByBonds(visible, (s) => s.skillId, withLinks([], links), {
    nameOf: (s) => s.skillName,
    invisibleOf: (s) => !!s.invisible
  })
  return ordered.rows
    .map((s) => ({
      ...s,
      ...(stats[s.skillId] ?? { type: '패시브' as const, attack: false, pieces: [] }),
      stage: s.hyper ? HYPER_STAGE : stages.get(s.jobId)!
    }))
    .sort((a, b) => a.stage - b.stage)
}

export function SkillStatsView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  // 다른 화면에 갔다 와도 보던 직업과 탭을 되살린다(사용자 요청 2026-12-29). 모듈 메모리라 앱을 다시 켜면 처음 상태다.
  const attack = params.has('tab') ? params.get('tab') === 'attack' : statsMemory.attack
  const Table = attack ? SkillAttackTable : Sheet
  const [jobs, setJobs] = useState<SkillJobList | null>(null)
  const [group, setGroupState] = useState<JobGroup | null>(null)
  const setGroup = (next: JobGroup): void => {
    statsMemory.classKey = next.classKey
    setGroupState(next)
  }
  const [error, setError] = useState('')
  // 상세 패널이 열리면 직업 사이드바를 접어 표의 스탯 열이 가로 스크롤 뒤로 밀리지 않게 한다.
  const [detailOpen, setDetailOpen] = useState(false)
  useEffect(() => {
    if (!version) return
    let active = true
    void window.api.listSkillJobs(version).then(
      (data) => {
        if (!active) return
        setJobs(data)
        const last = data.jobGroups.find((g) => g.classKey === statsMemory.classKey)
        if (last) setGroupState(last)
      },
      (reason) => {
        if (active) setError(getErrorMessage(reason))
      }
    )
    return () => {
      active = false
    }
  }, [version])
  return (
    <div
      className={
        'grid h-[calc(100vh-65px)] grid-rows-[minmax(0,1fr)] border-t border-app-border ' +
        (detailOpen ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[250px_minmax(0,1fr)]')
      }
    >
      {!detailOpen && (
        <SkillJobSidebar
          jobs={jobs}
          jobError={error}
          selectedGroup={group}
          onSelectGroup={setGroup}
        />
      )}
      <div className="grid min-w-0 min-h-0 grid-rows-[auto_minmax(0,1fr)]">
        {/* 탭 두 개는 같은 폭. 오른쪽은 같은 직업의 스킬 목록으로 가는 버튼(마지막 차수 탭) */}
        <div className="flex items-end gap-2 border-b border-app-border pt-1.5">
          <PageTabs
            name="스킬 수치"
            size="sm"
            className="[&>.page-tab]:w-32 [&>.page-tab]:-mb-px"
            active={attack ? 'attack' : 'passive'}
            tabs={[
              { id: 'passive', label: '패시브' },
              { id: 'attack', label: '공격' }
            ]}
            onSelect={(id) => {
              statsMemory.attack = id === 'attack'
              const next = new URLSearchParams(params)
              if (id === 'attack') next.set('tab', id)
              else next.delete('tab')
              setParams(next)
            }}
          />
          <button
            className="action-secondary mb-1.5 ml-auto mr-2 inline-flex h-8 items-center gap-2 py-0"
            disabled={!group}
            type="button"
            onClick={() => {
              if (!group) return
              void navigate(
                viewPaths['skill-list'] + '?' + listParamsFor(group.representativeJobId)
              )
            }}
          >
            <List aria-hidden="true" size={14} />
            스킬 목록
          </button>
        </div>
        {group ? (
          <Table
            key={version + ':' + group.representativeJobId}
            group={group}
            version={version}
            onDetailChange={setDetailOpen}
          />
        ) : (
          <p className="p-4 text-app-muted">
            {attack ? '공격 스킬 수치' : '1~4차 패시브 스킬 수치'}를 확인할 직업을 선택하세요.
          </p>
        )}
      </div>
    </div>
  )
}

// 열 폭(px). 스탯 열은 모두 같은 폭이고 머리글은 두 줄까지 접는다. 설명 열은 남는 폭을 쓴다.
const WIDTH = { name: 130, icon: 44, type: 72, stat: 52, unmatched: 44, desc: 160 }

function Sheet({
  version,
  group,
  onDetailChange
}: {
  version: string
  group: JobGroup
  onDetailChange: (open: boolean) => void
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [selected, select] = useState<Row | null>(null)
  const [filter, setFilter] = useState<AttackFilter>('all')
  // 폭은 이 화면만 따로 기억한다(스킬 묶음 기본 560px이면 스탯 열이 가로 스크롤 뒤로 밀린다).
  const split = usePanelSplit('single', {
    storageKey: 'maple-insight-skill-stats-panel-width',
    defaultWidth: 340
  })
  useEffect(() => {
    onDetailChange(!!selected)
  }, [selected, onDetailChange])
  useEffect(() => () => onDetailChange(false), [onDetailChange])
  // 상세 패널이 열려 있으면 Escape로 닫는다(사용자 요청 2026-12-30).
  useEffect(() => {
    if (!selected) return
    const close = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) select(null)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [selected])
  const [message, setMessage] = useState('스킬 읽는 중')
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)
  const icons = useSkillIcons(version, rows)
  const [images, setImages] = useState<SkillImageData>()
  useEffect(() => {
    if (!selected) return
    const { skillId, jobId } = selected
    let active = true
    void window.api.listSkillImages({ version, identities: [{ skillId, jobId }] }).then(
      (result) => {
        if (active) setImages(result[0])
      },
      () => {
        if (active) setImages(undefined)
      }
    )
    return () => {
      active = false
    }
  }, [version, selected])
  useEffect(() => {
    let active = true
    void loadRows(version, group).then(
      (result) => {
        if (active) {
          setRows(result)
          setMessage(result.length ? '' : '표시할 스킬이 없습니다.')
        }
      },
      (reason) => {
        if (active) setMessage(getErrorMessage(reason))
      }
    )
    return () => {
      active = false
    }
  }, [version, group])
  async function render() {
    setBusy(true)
    const stop = window.api.onSkillTooltipProgress(setMessage)
    try {
      setMessage('설치 버전 확인 중')
      setMessage(
        await window.api.renderSkillTooltips({ version, skillIds: rows.map((r) => r.skillId) })
      )
    } catch (error) {
      setMessage(getErrorMessage(error))
    } finally {
      stop()
      setBusy(false)
      refresh((n) => n + 1)
    }
  }
  const shown = rows.filter((r) => filter === 'all' || r.attack === (filter === 'attack'))
  // 열은 필터와 상관없이 직업 전체 기준으로 둔다(합계 줄이 늘 같은 열을 보이게).
  const columns = statPhrases.filter(([id]) =>
    rows.some((row) => row.pieces.some((p) => p.stat === id))
  )
  // 상시 합계도 필터와 상관없이 1~4차 전체로 계산한다.
  // 상위 단계(Ⅱ 등)가 덮어쓴 하위 스킬 스탯은 합계에서 빼고 표에 취소선으로 보인다.
  const overwritten = overwrittenStats(rows)
  const totals = passiveTotals(rows, overwritten)
  // 패널이 열리면 설명 열을 빼고(설명은 패널에 보인다) 나머지는 고정 폭으로 둔다.
  const showDesc = !selected
  const span = 4 + columns.length + (showDesc ? 1 : 0)
  const minWidth =
    WIDTH.name +
    WIDTH.icon +
    WIDTH.type +
    WIDTH.unmatched +
    columns.length * WIDTH.stat +
    (showDesc ? WIDTH.desc : 0)
  const stages = [...new Set(shown.map((r) => r.stage))]
  return (
    <div
      ref={split.gridRef}
      className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)]"
      style={{
        gridTemplateColumns: selected ? panelColumns(split.width, 'single') : 'minmax(0,1fr)'
      }}
    >
      <section className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-app-border p-3 text-small">
          <strong>
            {group.representativeName} · 패시브 ({shown.length})
          </strong>
          <Select
            aria-label="공격 스킬 필터"
            size="sm"
            value={filter}
            options={attackFilters}
            onChange={(value) => setFilter(value as AttackFilter)}
          />
          <button
            className="action-secondary rounded-app"
            disabled={!rows.length || busy}
            onClick={() => void render()}
          >
            툴팁 이미지 만들기
          </button>
          <span className="flex items-center gap-2 text-caption text-app-muted">
            {(Object.keys(typeTone) as SkillType[]).map((type) => (
              <span key={type} className="flex items-center gap-1">
                <span
                  className={'inline-block size-3 border border-app-border ' + typeTone[type]}
                />
                {type}
              </span>
            ))}
          </span>
          <span role="status" className="min-w-0 break-all">
            {message}
          </span>
        </div>
        <div className="min-h-0 overflow-auto">
          <table
            style={{ minWidth }}
            className="w-full table-fixed text-center text-small tabular-nums [&_td]:border [&_td]:border-app-border [&_td]:px-1 [&_th]:border [&_th]:border-app-border [&_th]:px-1 [&_th]:py-1.5 [&_th]:text-caption [&_th]:leading-tight [&_th]:break-keep"
          >
            <colgroup>
              <col style={{ width: WIDTH.name }} />
              <col style={{ width: WIDTH.icon }} />
              <col style={{ width: WIDTH.type }} />
              {showDesc && <col />}
              {columns.map(([id]) => (
                <col key={id} style={{ width: WIDTH.stat }} />
              ))}
              <col style={{ width: WIDTH.unmatched }} />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-app-surface-2">
              <tr>
                {[
                  '스킬명',
                  '아이콘',
                  '타입',
                  ...(showDesc ? ['스킬 설명'] : []),
                  ...columns.map((c) => c[1]),
                  '미분류'
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr aria-label="상시 합계" className="bg-app-surface-2 font-semibold">
                <td colSpan={3 + (showDesc ? 1 : 0)} className="py-2 text-left">
                  상시 합계{' '}
                  <span className="font-normal text-app-muted">
                    (1~4차 전체 + 투자한 하이퍼 패시브 · 쓸만한 컴뱃 오더스 적용)
                  </span>
                </td>
                {columns.map(([id]) => (
                  <td
                    key={id}
                    title={
                      id === 'final-damage' || id === 'ignore-defense'
                        ? '스킬끼리 곱연산'
                        : id === 'mastery'
                          ? '가장 큰 값(상위 스킬이 대체)'
                          : '합'
                    }
                  >
                    {totals[id] ?? ''}
                  </td>
                ))}
                <td />
              </tr>
              {stages.map((stage) => (
                <Fragment key={stage}>
                  {/* 스킬 목록 하이퍼 탭의 액티브 · 패시브 구분 줄처럼 차수마다 나눈다. */}
                  <tr aria-label={stageName(stage)}>
                    <td
                      colSpan={span}
                      className="bg-app-surface-2 py-1.5 text-left text-caption text-app-muted"
                    >
                      {stageName(stage)}
                    </td>
                  </tr>
                  {shown
                    .filter((row) => row.stage === stage)
                    .map((row) => (
                      <StatRow
                        key={row.skillId}
                        row={row}
                        columns={columns}
                        showDesc={showDesc}
                        selected={selected === row}
                        icon={icons[row.skillId]}
                        revision={revision}
                        version={version}
                        overwritten={overwritten.get(row.skillId)}
                        onToggle={() => select(selected === row ? null : row)}
                      />
                    ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <SkillDetailPanel
          key={selected.skillId}
          version={version}
          skill={selected}
          split={split}
          images={images?.skillId === selected.skillId ? images : undefined}
          action={
            <button className="action-secondary mt-2" onClick={() => select(null)}>
              닫기
            </button>
          }
        >
          <h3 className="mt-5 font-semibold">추출 결과</h3>
          <p className="text-small text-app-muted">
            {selected.type}
            {selected.attack ? ' · 공격' : ''}
          </p>
          {selected.pieces.length === 0 && <p>추출한 키가 없습니다.</p>}
          {selected.pieces.map((p, i) => (
            <div key={i} className="border-b border-app-border py-2 text-small break-words">
              <strong>
                {p.stat ?? '미분류 (매칭 실패)'} · {p.category}
              </strong>
              <div>{p.text}</div>
              <div className="text-app-muted">
                {p.phrase} · #{p.key} = {p.formula} → {p.value ?? '계산 불가'}
              </div>
            </div>
          ))}
        </SkillDetailPanel>
      )}
    </div>
  )
}

function StatRow({
  row,
  columns,
  showDesc,
  selected,
  icon,
  revision,
  version,
  overwritten,
  onToggle
}: {
  row: Row
  overwritten?: ReadonlySet<StatId>
  columns: (typeof statPhrases)[number][]
  showDesc: boolean
  selected: boolean
  icon: string | null | undefined
  revision: number
  version: string
  onToggle: () => void
}) {
  const { skillId, pieces } = row
  // 표시 코드(#c강조#, \\n)를 뺀 글자만 한 칸에 보인다.
  const desc = parseSkillMarkup(row.skillDesc ?? '', noVars)
    .map((t) => (t.kind === 'text' ? t.text : '#' + t.name))
    .join('')
  return (
    <tr
      className={
        'cursor-pointer hover:[&>td]:bg-app-text/6 ' +
        typeTone[row.type] +
        (selected ? ' outline-2 -outline-offset-2 outline-app-accent' : '')
      }
      // 글자를 드래그해 선택한 뒤 놓을 때는 행을 열고 닫지 않는다.
      onClick={() => {
        if (!selectingText()) onToggle()
      }}
    >
      <td className="truncate text-left" title={row.skillName}>
        <button aria-expanded={selected}>{row.skillName}</button>
        {!!row.bonus && (
          <span
            className="ml-1 text-caption text-app-accent"
            title={`쓸만한 컴뱃 오더스: 마스터 레벨 + ${row.bonus}로 계산`}
          >
            +{row.bonus}
          </span>
        )}
      </td>
      <td>
        <TooltipIcon key={revision} version={version} id={skillId} icon={icon} />
      </td>
      <td className="text-caption leading-tight">
        {row.type}
        {row.attack && <span className="block text-app-muted">공격</span>}
      </td>
      {showDesc && (
        <td title={desc} className="truncate text-left text-app-muted">
          {desc}
        </td>
      )}
      {columns.map(([id]) => (
        <td key={id}>
          {pieces
            .filter((p) => p.stat === id)
            .map((p, i) => (
              <div
                key={i}
                title={
                  overwritten?.has(id) ? p.text + '\n(상위 단계 스킬이 덮어씀 · 합계 제외)' : p.text
                }
                className={
                  (p.category === '상시' ? 'font-semibold' : 'opacity-60') +
                  (overwritten?.has(id) ? ' line-through opacity-50' : '')
                }
              >
                <span className="block truncate">{p.value ?? p.formula}</span>
                {short[p.category] && (
                  <span className="block text-caption leading-none">{short[p.category]}</span>
                )}
              </div>
            ))}
        </td>
      ))}
      <td>{pieces.filter((p) => !p.stat).length}</td>
    </tr>
  )
}

function TooltipIcon({ version, id, icon }: { version: string; id: string; icon?: string | null }) {
  const cache = useRef<Promise<string | null> | null>(null)
  const [image, setImage] = useState<string | null>()
  const [left, setLeft] = useState<number | null>(null)
  return (
    <span
      className="mx-auto grid size-9 place-items-center"
      onMouseEnter={(e) => {
        setLeft(Math.max(8, Math.min(e.clientX + 24, window.innerWidth - 436)))
        cache.current ??= window.api.readSkillTooltip({ version, skillIds: [id] }).catch(() => null)
        void cache.current.then(setImage)
      }}
      onMouseLeave={() => setLeft(null)}
    >
      {icon ? <img className="block size-8" alt="" src={icon} /> : '—'}
      {left !== null && (
        <span
          role="tooltip"
          style={{ left }}
          className="pointer-events-none fixed top-1/2 z-50 -translate-y-1/2 rounded-app bg-app-surface p-1 shadow-lg"
        >
          {image ? (
            <img alt="마스터 레벨 툴팁" className="max-h-[90vh] max-w-[420px]" src={image} />
          ) : image === null ? (
            '툴팁 이미지 없음'
          ) : (
            '읽는 중'
          )}
        </span>
      )}
    </span>
  )
}
