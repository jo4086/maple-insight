import { useEffect, useMemo, useState } from 'react'

import type { LinkSkill, SkillDetail } from '../../../../shared/skill-groups'
import type { SkillImageData } from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'

import { exclusiveEffects, exclusiveRule, linkView, withoutRule, type LinkView } from './link-model'
import { panelColumns, usePanelSplit } from './panel-split'
import { PANEL_BAR } from './source/panel-bar'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { LevelStepper, LevelText, SkillMarkup, SkillSourcePanel } from './source/SkillSourcePanel'

const none: ReadonlySet<string> = new Set()
const commonOf = (detail?: SkillDetail) =>
  new Map((detail?.common ?? []).map((r) => [r.name, String(r.value).trim()]))

function Icon({ src, size = 32 }: { src?: string | null; size?: number }): React.JSX.Element {
  return src ? (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className="shrink-0 [image-rendering:pixelated]"
    />
  ) : (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="block shrink-0 rounded border border-dashed border-app-border-strong"
    />
  )
}

/** 패널 본문: 이름·설명·최대 레벨·소유 직업·skillID와 레벨별 설명, 전용 추가 효과. */
function LinkSummary({
  view,
  details,
  icon,
  level,
  setLevel,
  showDetail
}: {
  view: LinkView
  details: Record<string, SkillDetail>
  icon?: string | null
  level: string
  setLevel: React.Dispatch<React.SetStateAction<string>>
  showDetail: (skillId: string) => void
}): React.JSX.Element {
  const use = view.use && details[view.use.skillId]
  const owner = view.owners
    .map((m) => details[m.skillId])
    .find((d) => d && exclusiveRule(d.skill.skillDesc ?? ''))
  const rule = owner && exclusiveRule(owner.skill.skillDesc ?? '')
  if (!use) return <p className="p-4">불러오는 중…</p>
  const max = use.maxLevel
  const current = Math.min(max, Math.max(1, Math.trunc(Number(level)) || 1))
  const effects =
    rule && owner && current >= rule.level
      ? exclusiveEffects(commonOf(owner), commonOf(use), current)
      : []
  // 소유자: 전용 효과 줄이 있는 본인용, 없으면 첫 본인용.
  const holder = owner ?? view.owners.map((m) => details[m.skillId]).find(Boolean)
  const ownerDesc = holder?.skill.skillDesc ?? ''
  const linkDesc = use.skill.skillDesc ?? ''
  const sameDesc = !!holder && withoutRule(ownerDesc) === withoutRule(linkDesc)
  const ownerLevel = holder && Math.min(holder.maxLevel, current)
  const levelDesc = (d: SkillDetail, lv: number) => d.levels.find((l) => l.level === lv)?.desc ?? ''
  const sameLevel = !!holder && levelDesc(holder, ownerLevel!) === levelDesc(use, current)
  const row = 'grid grid-cols-[88px_minmax(0,1fr)] gap-3 border-b border-app-border py-2'
  const label = (title: string, who: string) => (
    <dt className="text-app-muted">
      {title}
      <br />({who})
    </dt>
  )
  return (
    <div className="px-4 pb-6">
      <div className="flex items-center gap-3 py-3">
        <Icon src={icon} />
        <strong data-selectable className="text-[16px]">
          {view.link.name}
        </strong>
      </div>
      <dl data-selectable data-link-summary>
        {holder && (
          <div className={row} data-desc="owner">
            {label('스킬 설명', '소유자')}
            <dd className="whitespace-pre-wrap break-words leading-6">
              <SkillMarkup text={ownerDesc} vars={none} />
            </dd>
          </div>
        )}
        <div className={row} data-desc="link">
          {label('스킬 설명', '링크')}
          <dd className="whitespace-pre-wrap break-words leading-6">
            {sameDesc ? '-' : <SkillMarkup text={linkDesc} vars={none} />}
          </dd>
        </div>
        <div className={row}>
          <dt className="text-app-muted">maxLevel</dt>
          <dd>{max}</dd>
        </div>
        <div className={row}>
          <dt className="text-app-muted">소유 직업</dt>
          <dd>{view.ownerJobs.join(', ')}</dd>
        </div>
        <div className={row}>
          <dt className="text-app-muted">skillID</dt>
          <dd className="flex flex-wrap gap-x-4 gap-y-1">
            {view.ids.map(({ member, tag }) => (
              <button
                key={member.skillId}
                title="상세 정보 보기"
                className="font-mono hover:text-app-accent"
                onClick={() => showDetail(member.skillId)}
              >
                {member.skillId}
                <sup className="ml-0.5 font-sans text-app-muted">[{tag}]</sup>
              </button>
            ))}
          </dd>
        </div>
      </dl>
      <LevelStepper max={max} value={level} setValue={setLevel} />
      <p data-current-level className="pb-2 font-semibold">
        현재 {current}레벨
      </p>
      <dl data-selectable>
        {holder && (
          <div className={row} data-level="owner">
            {label('레벨 설명', '소유자')}
            <dd>
              <LevelText detail={holder} level={ownerLevel!} />
            </dd>
          </div>
        )}
        <div className={row} data-level="link">
          {label('레벨 설명', '링크')}
          <dd>{sameLevel ? '-' : <LevelText detail={use} level={current} />}</dd>
        </div>
      </dl>
      {rule && effects.length > 0 && (
        <div data-exclusive className="mt-3 text-app-warning">
          <p className="font-semibold">{rule.target} 전용 추가 효과</p>
          {effects.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * 스킬 데이터 > 링크 스킬. 왼쪽 표에서 행을 누르면 오른쪽 패널에 탭으로 열린다.
 * 패널은 늘 보이고 닫을 수 없다. 탭은 어느 스킬에도 딸리지 않는다(비교 보기와 다름).
 * 공식·스킬 정보 같은 원본은 「상세 정보」를 펼쳐야 보인다.
 */
export function SkillLinksView({ version }: { version: string }): React.JSX.Element {
  const [links, setLinks] = useState<LinkSkill[]>()
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [details, setDetails] = useState<Record<string, SkillDetail>>({})
  const [images, setImages] = useState<Record<string, string | null>>({})
  const [tabs, setTabs] = useState<string[]>([])
  const [active, setActive] = useState<string>()
  const [levels, setLevels] = useState<Record<string, string>>({})
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailIds, setDetailIds] = useState<Record<string, string>>({})
  const [openSections, setOpenSections] = useState<Section[]>([])
  const layout = !tabs.length ? 'single' : detailOpen ? 'expanded' : 'collapsed'
  const split = usePanelSplit(layout)

  useEffect(() => {
    let active = true
    void window.api.listLinkSkills().then(
      (value) => active && setLinks(value),
      (e: unknown) => active && setError(getErrorMessage(e))
    )
    return () => {
      active = false
    }
  }, [])
  const views = useMemo(() => (links ?? []).map(linkView), [links])
  // 표의 최대 레벨과 패널 계산에 쓰는 원본(링크용·본인용)을 한 번에 읽는다.
  useEffect(() => {
    if (!version || !views.length) return
    let active = true
    const ids = [
      ...new Set(views.flatMap((v) => [v.use, ...v.owners].flatMap((m) => (m ? [m.skillId] : []))))
    ]
    void Promise.all(
      ids.map((skillId) =>
        window.api.skillGroupDetail({ version, skillId }).then(
          (d) => [skillId, d] as const,
          () => undefined
        )
      )
    ).then((rows) => {
      if (active) setDetails(Object.fromEntries(rows.filter((r) => r !== undefined)))
    })
    // 대표 아이콘은 링크용 skillID, 없으면 첫 본인용.
    void window.api
      .listSkillImages({
        version,
        identities: views.flatMap((v) =>
          [v.use, v.owners[0]].flatMap((m) => (m ? [{ jobId: m.jobId, skillId: m.skillId }] : []))
        )
      })
      .then(
        (rows: SkillImageData[]) =>
          active && setImages(Object.fromEntries(rows.map((r) => [r.skillId, r.icon]))),
        () => {}
      )
    return () => {
      active = false
    }
  }, [version, views])

  const iconOf = (v: LinkView) =>
    (v.use && images[v.use.skillId]) || (v.owners[0] && images[v.owners[0].skillId]) || null
  const q = query.trim().toLowerCase()
  const shown = views.filter(
    (v) =>
      !q ||
      [v.link.name, v.holder, ...v.ownerJobs, ...v.ids.map((i) => i.member.skillId)].some((s) =>
        s.toLowerCase().includes(q)
      )
  )
  const current = views.find((v) => v.link.name === active)
  const detailId = current && (detailIds[current.link.name] ?? current.use?.skillId)

  function open(name: string) {
    setTabs((prev) => (prev.includes(name) ? prev : [...prev, name]))
    setActive(name)
  }
  function close(name: string) {
    const i = tabs.indexOf(name)
    const next = tabs.filter((t) => t !== name)
    setTabs(next)
    if (active === name) setActive(next[Math.min(i, next.length - 1)])
  }

  return (
    <section className="relative flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
      <div className="flex items-end gap-1 border-b border-app-border-strong pt-2">
        <h2 className="mr-6 self-center pb-2 text-[18px] font-bold">링크 스킬</h2>
        <span className="ml-auto self-center pb-2 text-app-muted">
          {version || '버전을 선택하세요.'}
        </span>
      </div>
      {error && <p className="py-3 text-app-danger">{error}</p>}
      <div className="flex items-center gap-3 py-4">
        <input
          type="search"
          aria-label="검색"
          placeholder="스킬명 · 직업 · skillID 검색"
          className="h-9 w-64 rounded-md border border-app-border-strong bg-app-input px-3"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="text-app-muted">{links ? shown.length + '개' : '불러오는 중…'}</span>
      </div>
      <div
        ref={split.gridRef}
        className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
        style={{ gridTemplateColumns: panelColumns(split.width, layout) }}
      >
        <div className="overflow-auto [scrollbar-gutter:stable]">
          <table className="w-full table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
            <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
              <tr>
                <th className="w-16">아이콘</th>
                <th>스킬명</th>
                <th>소지 직업</th>
                <th className="w-24">MaxLevel</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => {
                const name = v.link.name
                return (
                  <tr
                    key={name}
                    data-link-row={name}
                    aria-selected={active === name}
                    onClick={() => open(name)}
                    className={
                      'cursor-pointer border-b border-app-border ' +
                      (active === name
                        ? 'bg-app-accent-bg font-semibold'
                        : tabs.includes(name)
                          ? 'bg-app-surface-2'
                          : 'hover:bg-app-surface-hover')
                    }
                  >
                    <td>
                      <Icon src={iconOf(v)} />
                    </td>
                    <td className="font-semibold">{name}</td>
                    <td>{v.holder}</td>
                    <td>{(v.use && details[v.use.skillId]?.maxLevel) ?? '-'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {links && !shown.length && (
            <p className="py-10 text-center text-app-muted">표시할 링크 스킬이 없습니다.</p>
          )}
        </div>
        <div
          className="grid min-h-0 min-w-0"
          style={{
            gridTemplateColumns: !tabs.length
              ? 'minmax(0,1fr)'
              : detailOpen
                ? 'repeat(2,minmax(0,1fr))'
                : 'minmax(0,1fr) 32px'
          }}
        >
          <aside
            aria-label="링크 스킬 정보"
            className="relative flex min-h-0 min-w-0 flex-col border-l border-app-border bg-app-surface"
          >
            <div
              role="separator"
              aria-label="링크 스킬 패널 폭 조절"
              aria-orientation="vertical"
              tabIndex={0}
              className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none hover:bg-app-accent"
              onPointerDown={split.startDrag}
              onKeyDown={split.onKeyDown}
              onDoubleClick={split.reset}
            />
            <div
              role="tablist"
              aria-label="링크 스킬 탭"
              className={
                PANEL_BAR +
                ' flex min-w-0 shrink-0 items-end gap-1 overflow-x-auto border-b border-app-border bg-app-surface-2 px-2 [scrollbar-width:none]'
              }
            >
              {tabs.map((name) => (
                <div
                  key={name}
                  role="tab"
                  tabIndex={0}
                  aria-selected={active === name}
                  onClick={() => setActive(name)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setActive(name)
                  }}
                  className="-mb-px flex h-8 shrink-0 cursor-pointer items-center gap-2 border border-app-border bg-app-surface px-3 aria-selected:border-t-2 aria-selected:border-t-app-accent aria-selected:border-b-app-surface aria-selected:font-bold aria-selected:text-app-accent"
                >
                  {name}
                  <button
                    aria-label={name + ' 탭 닫기'}
                    className="text-app-muted hover:text-app-text"
                    onClick={(e) => {
                      e.stopPropagation()
                      close(name)
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]">
              {current ? (
                <LinkSummary
                  key={current.link.name}
                  view={current}
                  details={details}
                  icon={iconOf(current)}
                  level={levels[current.link.name] ?? '1'}
                  setLevel={(next) =>
                    setLevels((prev) => {
                      const old = prev[current.link.name] ?? '1'
                      return {
                        ...prev,
                        [current.link.name]: typeof next === 'function' ? next(old) : next
                      }
                    })
                  }
                  showDetail={(skillId) => {
                    setDetailIds((prev) => ({ ...prev, [current.link.name]: skillId }))
                    setDetailOpen(true)
                  }}
                />
              ) : (
                <p className="p-6 text-center text-app-muted">왼쪽 표에서 링크 스킬을 고르세요.</p>
              )}
            </div>
          </aside>
          {tabs.length > 0 &&
            (detailOpen && detailId ? (
              <div className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] border-l border-app-border">
                <div
                  className={
                    PANEL_BAR +
                    ' flex items-end gap-2 border-b border-app-border bg-app-surface-2 px-4'
                  }
                >
                  <span className="pb-1.5 font-semibold">상세 정보</span>
                  <button
                    data-detail-collapse
                    className="ml-auto pb-1.5 text-app-accent"
                    onClick={() => setDetailOpen(false)}
                  >
                    접기
                  </button>
                </div>
                <SkillSourcePanel
                  key={detailId}
                  version={version}
                  skillId={detailId}
                  open={openSections}
                  setOpen={setOpenSections}
                  label="링크 스킬 상세 정보"
                />
              </div>
            ) : (
              <button
                data-detail-expand
                aria-label="상세 정보 펼치기"
                className="flex min-h-0 flex-col items-center border-l border-app-border bg-app-surface-2 text-app-muted hover:text-app-text"
                onClick={() => setDetailOpen(true)}
              >
                <span
                  className={
                    PANEL_BAR +
                    ' flex items-center border-b border-app-border self-stretch justify-center'
                  }
                >
                  &lt;
                </span>
                <span className="flex flex-col items-center pt-3 leading-5 font-semibold">
                  {[...'상세정보'].map((c, i) => (
                    <span key={i}>{c}</span>
                  ))}
                </span>
              </button>
            ))}
        </div>
      </div>
    </section>
  )
}
