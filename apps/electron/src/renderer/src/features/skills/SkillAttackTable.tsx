import { Fragment, useEffect, useMemo, useState } from 'react'

import type { JobGroup } from '../../../../shared/job-data'
import { attackSheet, type AttackTarget, type AttackSkill } from '../../../../shared/skill-attack'
import { formatSkillNumber } from '../../../../shared/skill-formula'
import type { SkillImageData } from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'
import { selectingText } from '../../shared/lib/text-selection'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'
import { Select } from '../../shared/ui/select'

import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillTooltip } from './tooltip/SkillTooltip'
import { readHyperPicks } from './hyper-picks'
import { useSkillIcons } from './use-skill-icons'

async function loadAttacks(version: string, group: JobGroup): Promise<AttackSkill[]> {
  const stages = new Map(
    group.advancements.filter((a) => a.stage >= 1).map((a) => [a.jobId, a.stage])
  )
  const [skills, groups, bonds] = await Promise.all([
    window.api.listSkillData({
      version,
      jobIds: [...stages.keys(), '40000', '40001', '40002', '40003', '40004', '40005', '50000']
    }),
    window.api.listSkillGroups(version, { candidates: false, members: false }),
    window.api.listSkillBonds(version)
  ])
  const cores = bonds.jobCores?.[group.classKey]
  const fifth = new Set([...(cores?.fifthSkill ?? []), ...(cores?.fifthCommon ?? [])])
  const boostById = new Map(
    (bonds.fifthCores ?? [])
      .filter((c) => c.job === group.classKey)
      .flatMap((c) => c.skillIds.map((id) => [id, { id: c.skillIds[0], name: c.core }] as const))
  )
  const sixth = new Set(cores?.sixthEnhance)
  const hidden = new Set([...groups.hidden.map((s) => s.skillId), ...(bonds.dummies ?? [])])
  const visible = skills.flatMap((s) => {
    if (hidden.has(s.skillId)) return []
    const fifthCore = boostById.get(s.skillId)
    const stage =
      stages.get(s.jobId) ?? (fifthCore || fifth.has(s.skillId) ? 5 : sixth.has(s.skillId) ? 6 : 0)
    return stage ? [{ ...s, stage, fifthCore }] : []
  })
  if (!visible.length) return []
  const data = await window.api.listSkillAttacks({
    version,
    skillIds: visible.map((s) => s.skillId)
  })
  const loaded = visible.flatMap((s) => (data[s.skillId] ? [{ ...s, ...data[s.skillId] }] : []))
  const remaining = new Map(loaded.filter((s) => s.stage === 6).map((s) => [s.skillId, s]))
  const ordered: AttackSkill[] = loaded
    .filter((s) => s.stage !== 6)
    .sort((a, b) => a.stage - b.stage)
  const parts = (bonds.sixthParts ?? []).filter((p) => !p.job || p.job === group.classKey)
  function append(id: string, section: string) {
    const skill = remaining.get(id)
    if (!skill) return
    remaining.delete(id)
    ordered.push({ ...skill, section })
    for (const part of parts) {
      if (part.parent === id) for (const member of part.members) append(member.skillId, section)
    }
  }
  for (const bond of bonds.bonds ?? []) {
    if (bond.tier !== 'sixth' || bond.job !== group.classKey) continue
    for (const member of bond.members)
      append(member.skillId, bond.core ?? bond.members[0].skillName)
  }
  const children = new Set(parts.flatMap((p) => p.members.map((m) => m.skillId)))
  for (const id of remaining.keys()) if (!children.has(id)) append(id, '스킬 코어')
  for (const id of remaining.keys()) append(id, '스킬 코어')
  return ordered
}

type Row = ReturnType<typeof attackSheet>['rows'][number]
function sources(row: Row) {
  return [
    ...row.cores.map(
      (c) =>
        c.skillName +
        ' (Lv. ' +
        c.level +
        ') · 최종뎀 +' +
        c.final +
        '% · 방무 +' +
        c.ignore +
        '% · 보공 +' +
        c.boss +
        '%'
    ),
    ...row.deps.map((d) => `+${d.amount}%p (${d.source})`),
    ...row.applied.map(
      (h) =>
        h.skillName +
        (h.kind === '쿨타임 리듀스' ? ' −' : ' +') +
        h.amount +
        (['보너스 어택', '스플릿 어택'].includes(h.kind) ? '회' : '%') +
        (h.kind === '스플릿 어택' ? ' × ' + h.scale + '%' : '')
    )
  ].join('\n')
}
function displayValue(value?: number) {
  return value === undefined ? '—' : formatSkillNumber(value)
}

function Extraction({ row }: { row: Row }) {
  return (
    <div className="mt-5 text-small break-words">
      <h3 className="font-semibold">공격 추출 결과</h3>
      <p>
        {row.override ? '재정의 적용' : '자동 추출'} · 레벨 {row.level}
      </p>
      {[...row.phases, ...row.alternate].map((p, i) => (
        <div key={i} className="border-b border-app-border py-2">
          <strong>{i < row.phases.length ? '페이즈 ' + (i + 1) : '대체'}</strong>
          <div>{p.text}</div>
          {[p.damage, p.hits, p.casts].map((v, j) => (
            <div key={j}>
              {['데미지', '공격', '발동'][j]} · {v.token} = {v.formula} → {displayValue(v.value)}
            </div>
          ))}
        </div>
      ))}
      {row.coreBonus !== undefined && <p>6차 강화 최종 데미지 +{row.coreBonus}%</p>}
      <p className="whitespace-pre-line">{sources(row)}</p>
      {row.cooldown !== undefined && <p>재사용 대기시간 {displayValue(row.cooldown)}초</p>}
      <p>
        기본 딜레이 · {row.delay.source} {displayValue(row.delay.initial)}
        {row.delay.hasCancel &&
          ` − 캔슬 ${displayValue(row.delay.cancel)} = ${displayValue(row.delay.deducted)}`}
        ms
        {row.delay.hasCancel && ' (차감 추정)'}
        {row.delay.needsReview && ' · 확인 필요'}
      </p>
      {row.formulas.attackDelay !== undefined && <p>attackDelay = {row.formulas.attackDelay}</p>}
      {row.delay.hasCancel && <p>cancelableTime = {row.formulas.cancelableTime}</p>}
      {row.action?.actions.map((a, i) => (
        <p key={i}>
          {a.name} · {a.delay}ms
        </p>
      ))}
      {Object.entries(row.action?.timing ?? {}).map(([key, value]) => (
        <p key={key}>
          {key} · {value}
        </p>
      ))}
    </div>
  )
}

let lastTarget: AttackTarget = 'boss'
const iconWidth = 'w-14 min-w-14 max-w-14'

export function SkillAttackTable({
  version,
  group,
  onDetailChange
}: {
  version: string
  group: JobGroup
  onDetailChange: (open: boolean) => void
}) {
  const [target, setTarget] = useState(lastTarget)
  const [skills, setSkills] = useState<AttackSkill[]>([])
  const [message, setMessage] = useState('스킬 읽는 중')
  const [levels, setLevels] = useState<Record<string, number>>({})
  const [enabled, setEnabled] = useState<Record<string, boolean>>({})
  const [id, select] = useState('')
  const [images, setImages] = useState<SkillImageData>()
  const split = usePanelSplit('single', {
    storageKey: 'maple-insight-skill-stats-panel-width',
    defaultWidth: 340
  })
  useEffect(() => {
    let active = true
    void loadAttacks(version, group).then(
      (data) => {
        if (active) {
          setSkills(data)
          setMessage('')
        }
      },
      (err) => {
        if (active) setMessage(getErrorMessage(err))
      }
    )
    return () => {
      active = false
    }
  }, [version, group])
  // 스킬 목록에서 하이퍼 패시브 투자를 골랐으면 그 선택이 기본값이다(없으면 리인포스 등 기본 규칙). 이 표의 체크는 임시로 덮어쓴다.
  const [picks] = useState(() => readHyperPicks(group.classKey))
  const { rows, hypers, enhancements, fifthEnhancements, unlinked } = useMemo(() => {
    const base = picks.length
      ? Object.fromEntries(
          skills.filter((s) => s.hyper === 1).map((s) => [s.skillId, picks.includes(s.skillId)])
        )
      : {}
    return attackSheet(skills, levels, { ...base, ...enabled }, { target })
  }, [skills, levels, enabled, target, picks])
  const icons = useSkillIcons(version, rows)
  const selected = rows.find((r) => r.skillId === id)
  const jobId = selected?.jobId
  useEffect(() => {
    onDetailChange(!!jobId)
    if (!jobId) return
    let active = true
    void window.api.listSkillImages({ version, identities: [{ skillId: id, jobId }] }).then(
      (data) => {
        if (active) setImages(data[0])
      },
      () => {
        if (active) setImages(undefined)
      }
    )
    return () => {
      active = false
      onDetailChange(false)
    }
  }, [id, jobId, onDetailChange, version])
  useEffect(() => {
    if (!jobId) return
    function close(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !document.querySelector('[role="combobox"][aria-expanded="true"]')
      )
        select('')
    }
    window.addEventListener('keydown', close, true)
    return () => window.removeEventListener('keydown', close, true)
  }, [jobId])
  const columns = Array.from(
    { length: Math.max(1, ...rows.map((r) => r.phases.length)) },
    (_, i) => i
  )
  function levelSelect(skill: AttackSkill) {
    const levelId = skill.fifthCore?.id ?? skill.skillId
    const max = skill.maxLevel ?? 1
    return (
      <Select
        size="sm"
        className="w-20 shrink-0"
        aria-label={(skill.fifthCore?.name ?? skill.skillName) + ' 레벨'}
        value={String(levels[levelId] ?? max)}
        options={Array.from({ length: max + 1 }, (_, i) => ({
          value: String(i),
          label: String(i)
        }))}
        onChange={(v) => setLevels((prev) => ({ ...prev, [levelId]: Number(v) }))}
      />
    )
  }
  return (
    <div
      ref={split.gridRef}
      className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)]"
      style={{
        gridTemplateColumns: selected ? panelColumns(split.width, 'single') : 'minmax(0,1fr)'
      }}
    >
      <section className="flex min-h-0 min-w-0 flex-col text-small">
        <div className="flex shrink-0 items-center gap-3 overflow-x-auto border-b border-app-border p-3 whitespace-nowrap">
          <strong>
            {group.representativeName} · 공격 ({rows.length})
          </strong>
          <div
            role="group"
            aria-label="공격 대상"
            className="relative grid w-28 shrink-0 grid-cols-2 rounded-app border border-app-border"
          >
            <span
              aria-hidden="true"
              className={
                'absolute inset-y-0 left-0 w-1/2 rounded-app bg-app-accent-bg transition-transform ' +
                (target === 'boss' ? 'translate-x-full' : 'translate-x-0')
              }
            />
            {(['normal', 'boss'] as const).map((value) => (
              <button
                key={value}
                type="button"
                className="relative py-1 aria-pressed:font-bold aria-pressed:text-app-accent"
                aria-pressed={target === value}
                onClick={() => {
                  lastTarget = value
                  setTarget(value)
                }}
              >
                {value === 'boss' ? '보스' : '일반'}
              </button>
            ))}
          </div>
          {hypers.map((h) => (
            <label key={h.skillId} className="flex items-center gap-1" title={h.h}>
              <input
                type="checkbox"
                disabled={!h.valid}
                checked={h.checked && h.valid}
                onChange={() => setEnabled((prev) => ({ ...prev, [h.skillId]: !h.checked }))}
              />
              {h.skillName}
              {!h.valid && ' (미적용)'}
            </label>
          ))}
        </div>
        {[fifthEnhancements, enhancements].map(
          (items, i) =>
            items.length > 0 && (
              <div
                key={i}
                className="flex shrink-0 flex-wrap items-center gap-3 p-2 whitespace-nowrap"
              >
                <strong>{i + 5}차 강화</strong>
                {items.map((s) => (
                  <div key={s.skillId} className="flex shrink-0 items-center gap-1">
                    {s.fifthCore?.name ?? s.skillName}
                    {levelSelect(s)}
                  </div>
                ))}
              </div>
            )
        )}
        {!rows.length ? (
          <p role="status" className="p-3">
            {message || '표시할 공격 스킬이 없습니다.'}
          </p>
        ) : (
          <div className="min-h-0 overflow-auto">
            <table className="w-full border-separate border-spacing-0 [&_td]:align-middle [&_th]:align-middle [&_thead_th]:bg-app-surface-2 text-center whitespace-nowrap tabular-nums [&_td]:border-r [&_td]:border-b [&_td]:border-app-border [&_td]:px-2 [&_th]:border-r [&_th]:border-b [&_th]:border-app-border border-l border-t border-app-border [&_th]:p-1.5 [&_th]:text-caption">
              <thead className="sticky top-0 z-10 bg-app-surface-2">
                <tr>
                  {['차수', '스킬명', '아이콘', '레벨'].map((t) => (
                    <th key={t} rowSpan={2} className={t === '아이콘' ? iconWidth : undefined}>
                      {t}
                    </th>
                  ))}
                  {columns.map((i) => (
                    <th key={i} colSpan={3}>
                      페이즈 {i + 1}
                    </th>
                  ))}
                  <th colSpan={4}>스킬 한정 (%)</th>
                  {[
                    '강화 최종뎀',
                    '6차 강화',
                    '기본 딜레이',
                    '풀공속 딜레이',
                    '공속',
                    '의존성',
                    '확인 필요'
                  ].map((t) => (
                    <th key={t} rowSpan={2}>
                      {t}
                    </th>
                  ))}
                </tr>
                <tr>
                  {columns.map((i) => (
                    <Fragment key={i}>
                      <th>데미지%</th>
                      <th>공격</th>
                      <th>발동</th>
                    </Fragment>
                  ))}
                  <th>데미지</th>
                  <th>보공</th>
                  <th>방무</th>
                  <th>크리율</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => {
                  const previous = rows[index - 1]
                  const span = 15 + columns.length * 3
                  const open = id === r.skillId
                  const source = sources(r)
                  return (
                    <Fragment key={r.skillId}>
                      {previous?.stage !== r.stage && (
                        <tr aria-label={r.stage + '차'}>
                          <td
                            colSpan={span}
                            className="bg-app-surface-2 py-1.5 text-left text-caption text-app-muted"
                          >
                            {r.stage}차
                          </td>
                        </tr>
                      )}
                      {r.section && previous?.section !== r.section && (
                        <tr>
                          <td colSpan={span} className="py-1 text-left text-caption font-semibold">
                            {r.section}
                          </td>
                        </tr>
                      )}
                      <tr
                        className={
                          'cursor-pointer hover:[&>td]:bg-app-text/6 ' +
                          (open ? 'bg-app-accent-bg' : 'bg-app-info-bg/60')
                        }
                        onClick={() => {
                          if (!selectingText()) select(open ? '' : r.skillId)
                        }}
                      >
                        <td>{r.stage}차</td>
                        <td className="text-left">
                          <button aria-expanded={open}>{r.skillName}</button>
                        </td>
                        <td className={iconWidth}>
                          <SkillTooltip
                            icon={icons[r.skillId]}
                            level={r.level || undefined}
                            skillId={r.skillId}
                            version={version}
                          >
                            {icons[r.skillId] ? (
                              <img
                                className="block size-8"
                                alt=""
                                src={icons[r.skillId] ?? undefined}
                              />
                            ) : (
                              '—'
                            )}
                          </SkillTooltip>
                        </td>
                        <td onClick={r.stage === 6 ? (e) => e.stopPropagation() : undefined}>
                          {r.stage === 6 ? levelSelect(r) : r.level}
                          {!!r.bonus && r.stage !== 6 && (
                            <span
                              className="block text-caption leading-none text-app-accent"
                              title="쓸만한 컴뱃 오더스로 마스터 레벨 + 보정"
                            >
                              +{r.bonus}
                            </span>
                          )}
                        </td>
                        {columns.map((i) => {
                          const p = r.phases[i]
                          if (!p)
                            return (
                              <td key={i} colSpan={3}>
                                —
                              </td>
                            )
                          const title = `적용 전 ${displayValue(p.damage.value)}% · ${displayValue(p.hits.value)}번 · ${displayValue(p.casts.value)}회\n${source}`
                          return (
                            <Fragment key={i}>
                              {[p.finalDamage, p.finalHits, p.finalCasts].map((v, j) => (
                                <td key={j} title={title}>
                                  {displayValue(v)}
                                </td>
                              ))}
                            </Fragment>
                          )
                        })}
                        {[r.damage, r.boss, r.ignore, r.critical].map((v, i) => (
                          <td key={i} title={source}>
                            {displayValue(v)}
                          </td>
                        ))}
                        <td title={source}>
                          {r.cores.length ? '× ' + displayValue(r.fifthFactor) : '—'}
                        </td>
                        <td>{r.coreBonus === undefined ? '—' : '+' + r.coreBonus + '%'}</td>
                        <td>{displayValue(r.delay.base)}</td>
                        <td>{displayValue(r.delay.full)}</td>
                        <td>
                          {r.delay.fixed ? '고정' : '적용'}
                          {r.delay.reason && ' · ' + r.delay.reason}
                          {r.action?.keyDown && ' · 속사기 후보'}
                        </td>
                        <td>
                          {r.deps.map((d, i) => (
                            <div key={d.id + '-' + i}>
                              +{d.amount}%p ({d.source})
                            </div>
                          ))}
                        </td>
                        <td>{r.needsReview && '확인 필요'}</td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {selected && (
        <SkillDetailPanel
          key={id}
          version={version}
          skill={selected}
          split={split}
          images={images?.skillId === id ? images : undefined}
          action={
            <button className="action-secondary mt-2" onClick={() => select('')}>
              닫기
            </button>
          }
        >
          <Extraction row={selected} />
          {unlinked.length > 0 && (
            <details className="mt-3 text-small">
              <summary>직업 전체 미연결 ({unlinked.length})</summary>
              {unlinked.map((d, i) => (
                <p key={i}>
                  {d.source} → {d.target} +{d.amount}%p
                </p>
              ))}
            </details>
          )}
        </SkillDetailPanel>
      )}
    </div>
  )
}
