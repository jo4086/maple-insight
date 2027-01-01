import { ChevronDown, ChevronRight, Link2 } from 'lucide-react'
import { Fragment } from 'react'
import { Link } from 'react-router'

import type { JobGroup } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import { selectingText } from '../../shared/lib/text-selection'

import { bondTitle, linkTitle, type BondMark, type CopyMark } from './bond-model'
import { coreSelection, type TableItem } from './core-rows'
import { CoreIcon } from './CoreIcon'
import type { visibility } from './group-model'
import { stageLabel, transcendentOf } from './skill-stage'
import { HYPER_PICK_LIMIT } from './hyper-picks'
import { SkillIcon } from './SkillIcon'
import { SkillTooltip } from './tooltip/SkillTooltip'

type SkillTableProps = {
  state: ReturnType<typeof visibility>
  /** skillID → 결합 띠 */
  bonds?: Map<string, BondMark>
  /** 같은 이름 묶음 둘째 띠 */
  copies?: Map<string, CopyMark>
  /** skillID → 「차수 · 직업」 칸 문구(5차·6차 코어 하위 탭) */
  stageLabels?: Map<string, string>
  /** skillID → 「차수 · 직업」 칸에 마우스를 올리면 보일 코어 이름 */
  stageTitles?: Map<string, string>
  /** skillID → 공용 스킬 페이지 경로(정령의 축복 · 5차 에르다 노바 등). 이름이 링크로 보인다. */
  sharedLinks?: Map<string, string>
  checked: string[]
  onCheck: (ids: string[], value: boolean) => void
  skills: SkillSummary[]
  hasFilteredSkills: boolean
  selectedStage: string
  selectedGroup: JobGroup | null
  selectedSkillId: string | undefined
  images: Record<string, SkillImageData>
  /** 있으면 아이콘에 인게임 스킬 툴팁(레벨 비교)을 붙인다 */
  version?: string
  onSelectSkill: (skillId: string) => void
  /** 코어 행이 섞인 목록(6차 마스터리 · 5차 강화 코어). 없으면 skills를 그대로 그린다. */
  items?: TableItem<SkillSummary>[]
  onToggleCore?: (key: string) => void
  /** 주황 부속을 가진 행: 「부속 n」 단추로 부속을 펼치고 닫는다 */
  partToggles?: Map<string, { count: number; open: boolean }>
  onTogglePart?: (skillId: string) => void
  /** 하이퍼 탭: 투자한 하이퍼 패시브(최대 5개)와 켜고 끄기. 「최대 레벨」 칸에 투자 체크가 보인다. */
  hyperPicks?: string[]
  onHyperPick?: (skillId: string, on: boolean) => void
  /** 랭커 집계: 공백 뺀 스킬 이름 → 투자한 인원, 집계 인원 */
  hyperCounts?: Record<string, number>
  hyperTotal?: number
}

export function SkillTable({
  state,
  bonds,
  copies,
  stageLabels,
  stageTitles,
  sharedLinks,
  checked,
  onCheck,
  skills,
  hasFilteredSkills,
  selectedStage,
  selectedGroup,
  selectedSkillId,
  images,
  version,
  onSelectSkill,
  items,
  onToggleCore,
  partToggles,
  onTogglePart,
  hyperPicks,
  onHyperPick,
  hyperCounts,
  hyperTotal
}: SkillTableProps): React.JSX.Element {
  const list: TableItem<SkillSummary>[] = items ?? skills.map((skill) => ({ type: 'skill', skill }))
  // 페이지 전체 선택: 닫힌 코어의 구성까지
  // 하이퍼 탭: 액티브(hyper 2) · 패시브(hyper 1) 구분 행. 행은 액티브 → 패시브 순으로 온다(SkillListView).
  const sections = new Map<number, string>()
  if (selectedStage === 'hyper') {
    let last: number | null | undefined
    list.forEach((item, index) => {
      if (item.type !== 'skill' || !item.skill.hyper || item.skill.hyper === last) return
      last = item.skill.hyper
      sections.set(index, HYPER_SECTION[last] ?? '')
    })
  }
  const pageIds = list.flatMap((item) =>
    item.type === 'core' ? (item.open ? [] : item.core.memberIds) : [item.skill.skillId]
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] table-fixed border-collapse text-left text-small">
        <colgroup>
          <col className="w-10" />
          <col className="w-[96px]" />
          <col className="w-[64px]" />
          <col className="w-[280px]" />
          <col />
          <col className="w-[160px]" />
          <col className="w-[80px]" />
          <col className="w-[50px]" />
          <col className="w-[64px]" />
        </colgroup>
        <thead className="bg-app-border text-app-text">
          <tr>
            <th className="pl-3 align-middle">
              <input
                type="checkbox"
                className="block"
                aria-label="현재 페이지 전체 선택"
                checked={pageIds.length > 0 && pageIds.every((id) => checked.includes(id))}
                onChange={(e) => onCheck(pageIds, e.target.checked)}
              />
            </th>
            <th className="px-1 py-2">스킬 ID</th>
            <th className="px-0 py-2 text-center">아이콘</th>
            <th className="px-3 py-2">스킬명</th>
            <th className="px-3 py-2">묶음</th>
            <th className="px-3 py-2">차수 · 직업</th>
            <th className="px-3 py-2">invisible</th>
            <th className="px-0 py-2 text-center">타입</th>
            <th className="px-0 py-2 text-center">최대 레벨</th>
          </tr>
        </thead>
        <tbody>
          {list.map((item, index) => (
            <Fragment
              key={
                (item.type === 'core' ? 'core:' + item.core.key : item.skill.skillId) + ':' + index
              }
            >
              {sections.has(index) && (
                <tr
                  data-section={sections.get(index)}
                  className="border-b border-app-border bg-app-surface-2"
                >
                  <td
                    colSpan={9}
                    className="px-3 py-2 text-caption font-semibold tracking-wide text-app-muted"
                  >
                    {sections.get(index)}
                    {sections.get(index) === HYPER_SECTION[1] && onHyperPick && (
                      <span className="ml-2 font-normal">
                        · 투자 {hyperPicks?.length ?? 0}/{HYPER_PICK_LIMIT} (스킬 수치에 반영)
                      </span>
                    )}
                  </td>
                </tr>
              )}
              {renderItem(item)}
            </Fragment>
          ))}
        </tbody>
      </table>
      {!hasFilteredSkills && (
        <p className="py-10 text-center text-small text-app-muted">
          {selectedStage === '5' || selectedStage === '6'
            ? '이 구분의 코어 스킬을 찾지 못했습니다.'
            : '표시할 스킬이 없습니다.'}
        </p>
      )}
    </div>
  )

  function renderItem(item: TableItem<SkillSummary>) {
    if (item.type === 'core') {
      const { core, open } = item
      const id = coreSelection(core.key)
      const selected = selectedSkillId === id
      return (
        <tr
          aria-expanded={open}
          aria-selected={selected}
          className="skill-row cursor-pointer border-b border-app-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent"
          data-tone="core"
          data-core-row={core.key}
          key={id}
          tabIndex={0}
          onClick={() => {
            if (!selectingText()) onSelectSkill(id)
          }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onSelectSkill(id)
            }
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') onToggleCore?.(core.key)
          }}
        >
          <td className="relative pl-3 align-middle">
            <input
              type="checkbox"
              className="block"
              aria-label={core.title + ' 구성 전체 선택'}
              checked={core.memberIds.every((m) => checked.includes(m))}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onCheck(core.memberIds, e.target.checked)}
            />
          </td>
          <td className="px-1 py-3">
            <button
              aria-label={(open ? '접기: ' : '펼치기: ') + core.title}
              className="flex items-center gap-1 rounded-app text-caption text-app-muted hover:text-app-text"
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleCore?.(core.key)
              }}
            >
              {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              {open ? '접기' : '펼치기'}
            </button>
          </td>
          <td className="px-0 py-2 text-center">
            <CoreIcon srcs={core.iconIds.map((i) => images[i]?.icon)} />
          </td>
          <td className="truncate px-3 py-3 font-semibold" title={core.title}>
            {core.title}
          </td>
          <td className="px-3 py-3 text-caption text-app-muted">구성 {core.skillCount}개</td>
          <td className="truncate px-3 py-3 text-app-muted">{core.label}</td>
          <td className="px-3 py-3 text-app-muted">—</td>
          <td className="px-0 py-3 text-center text-app-muted">—</td>
          <td className="px-0 py-3 text-center text-app-muted">—</td>
        </tr>
      )
    }
    const { skill } = item
    const hidden = state.hidden.has(skill.skillId)
    const owner = state.owners.get(skill.skillId)
    const bond = bonds?.get(skill.skillId)
    // 부속을 가진 행은 주황, 펼친 부속(과 그 사본)은 연한 주황
    const partOwner = bond?.copyOf ? bonds?.get(bond.copyOf) : bond
    const tone = partToggles?.has(skill.skillId) ? 'parent' : partOwner?.part ? 'part' : undefined
    const job = selectedGroup?.advancements.find(({ jobId }) => jobId === skill.jobId)
    return (
      <tr
        aria-selected={selectedSkillId === skill.skillId}
        className={`skill-row ${hidden ? 'opacity-55' : ''} cursor-pointer border-b border-app-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent`}
        data-tone={tone}
        data-in-core={item.inCore}
        key={skill.skillId}
        tabIndex={0}
        onClick={() => {
          if (!selectingText()) onSelectSkill(skill.skillId)
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelectSkill(skill.skillId)
          }
        }}
      >
        <td className="relative pl-3 align-middle" title={bond ? bondTitle(bond) : undefined}>
          <input
            type="checkbox"
            className="block"
            aria-label={skill.skillName + ' 선택'}
            checked={checked.includes(skill.skillId)}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onCheck([skill.skillId], e.target.checked)}
          />
        </td>
        <td className="truncate px-1 py-3 font-mono text-[10px]" title={skill.skillId}>
          {skill.skillId}
        </td>
        <td className="px-0 py-2 text-center">
          {version ? (
            <SkillTooltip
              icon={images[skill.skillId]?.icon}
              skillId={skill.skillId}
              version={version}
            >
              <SkillIcon src={images[skill.skillId]?.icon} />
            </SkillTooltip>
          ) : (
            <SkillIcon src={images[skill.skillId]?.icon} />
          )}
        </td>
        {/* 펼친 코어 안의 행은 스킬명을 들여 쓴다(왼쪽 안내선은 skill-table.css) */}
        <td className={item.inCore ? 'py-3 pr-3 pl-7' : 'px-3 py-3'}>
          <span className="flex min-w-0 items-center gap-2">
            {sharedLinks?.has(skill.skillId) ? (
              <Link
                className="flex min-w-0 items-center gap-1 font-semibold text-app-text underline decoration-app-muted underline-offset-2"
                title={skill.skillName + ' · 공용 스킬에서 보기'}
                to={sharedLinks.get(skill.skillId) ?? '/skill/common'}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="truncate">{skill.skillName}</span>
                <Link2 aria-label="공용 스킬 링크" className="shrink-0 text-app-muted" size={14} />
              </Link>
            ) : copies?.get(skill.skillId)?.kind === 'invisible' ? (
              // 같은 이름 invisible 사본: 원본 바로 아래 들여 쓴 하위 행
              <span
                className="flex min-w-0 items-center gap-1.5 pl-3 text-app-muted"
                title={skill.skillName + ' · 위 스킬의 invisible 사본'}
              >
                <span aria-hidden="true" className="shrink-0">
                  └
                </span>
                <span className="truncate">{skill.skillName}</span>
              </span>
            ) : (
              <span className="truncate font-semibold" title={skill.skillName}>
                {skill.skillName}
              </span>
            )}
            {partToggles?.has(skill.skillId) && (
              <button
                aria-expanded={partToggles.get(skill.skillId)?.open}
                aria-label={
                  (partToggles.get(skill.skillId)?.open ? '부속 접기: ' : '부속 펼치기: ') +
                  skill.skillName
                }
                className="inline-flex shrink-0 items-center gap-0.5 border border-[#f97316]/60 bg-transparent px-1.5 py-0.5 text-caption text-[#ea580c] hover:bg-[#f97316]/15"
                data-part-toggle={partToggles.get(skill.skillId)?.open ? 'open' : 'closed'}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onTogglePart?.(skill.skillId)
                }}
              >
                {partToggles.get(skill.skillId)?.open ? (
                  <ChevronDown size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
                부속 {partToggles.get(skill.skillId)?.count}{' '}
                {partToggles.get(skill.skillId)?.open ? '접기' : '펼치기'}
              </button>
            )}
            {bond?.link && (
              // 레벨 공유 · 전환 트리거: 짝 바로 아래 나열, 관계만 표시(사용자 2026-12-24)
              <span
                className="shrink-0 border border-app-border px-1.5 text-caption leading-4 text-app-muted"
                data-link={bond.link.kind}
                title={linkTitle(bond.link)}
              >
                {bond.link.kind === 'level' ? '레벨 공유' : '전환'}
              </span>
            )}
            {hidden && <span className="shrink-0 text-caption text-app-muted">숨김</span>}
            {selectedStage === 'hyper' && skill.hyper === 1 && onHyperPick && (
              <span className="ml-auto shrink-0">
                <HyperPick
                  on={!!hyperPicks?.includes(skill.skillId)}
                  full={(hyperPicks?.length ?? 0) >= HYPER_PICK_LIMIT}
                  name={skill.skillName}
                  onChange={(on) => onHyperPick(skill.skillId, on)}
                  ranker={
                    hyperTotal
                      ? `${hyperCounts?.[skill.skillName.replace(/\s+/g, '')] ?? 0}/${hyperTotal}`
                      : undefined
                  }
                />
              </span>
            )}
          </span>
        </td>
        {/* 구성 1개 묶음은 단독이다. */}
        <td className="truncate px-3 py-3">
          {owner && (
            <Link
              className="text-caption text-app-accent underline"
              title={owner.name}
              to={
                '/skill-groups?group=' +
                owner.key +
                (owner.members.length === 1 ? '&view=singles' : '')
              }
              onClick={(e) => e.stopPropagation()}
            >
              {owner.members.length === 1 ? '단독' : '묶음 · ' + owner.name}
            </Link>
          )}
        </td>
        <td className="truncate px-3 py-3 text-app-muted" title={stageTitles?.get(skill.skillId)}>
          {stageLabels?.get(skill.skillId) ??
            (sharedLinks?.has(skill.skillId)
              ? '공용'
              : transcendentOf(selectedGroup)?.includes(skill.skillName.trim())
                ? '초월자 · ' + selectedGroup?.representativeName
                : job
                  ? `${skill.hyper === 1 ? '하이퍼' : stageLabel(String(job.stage))} · ${job.displayName || job.jobName || selectedGroup?.representativeName}`
                  : skill.jobId)}
        </td>
        <td className={'px-3 py-3 ' + (skill.invisible ? 'text-app-warning' : 'text-app-muted')}>
          {skill.invisible === null ? '—' : skill.invisible ? 'True' : 'False'}
        </td>
        <td className="px-0 py-3 text-center text-app-muted" title="액티브·패시브 분류 예정">
          —
        </td>
        <td className="px-0 py-3 text-center whitespace-nowrap">{skill.maxLevel ?? '—'}</td>
      </tr>
    )
  }
}

/** 원본 ms_skill hyper: 2 = 하이퍼 액티브(직업 전용 2개 + 소속군 공용 버프 1개), 1 = 하이퍼 패시브(강화 9개) */
const HYPER_SECTION: Record<number, string> = { 2: '액티브', 1: '패시브' }

/** 하이퍼 패시브 투자 체크(레벨 0 ↔ 1). 5개를 채우면 나머지는 켤 수 없다. */
function HyperPick({
  on,
  full,
  name,
  onChange,
  ranker
}: {
  on: boolean
  full: boolean
  name: string
  onChange: (on: boolean) => void
  /** 랭커 중 투자한 인원 「m/n」 */
  ranker?: string
}) {
  return (
    <label
      className="inline-flex cursor-pointer items-center gap-1 text-caption"
      title={!on && full ? '하이퍼 패시브는 최대 5개까지 투자할 수 있습니다.' : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="checkbox"
        aria-label={name + ' 투자'}
        checked={on}
        disabled={!on && full}
        onChange={(e) => onChange(e.target.checked)}
      />
      {on ? 'Lv 1' : 'Lv 0'}
      {ranker && (
        <span className="text-app-muted" title="랭커 중 투자한 인원">
          · {ranker}
        </span>
      )}
    </label>
  )
}
