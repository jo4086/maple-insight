import { RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import type {
  PatchDetail,
  PatchListResult,
  PatchSkill,
  PatchSummary
} from '../../../../shared/patch-view'
import { WorkspacePage } from '../../shared/ui/page'

import { changeLabel, descLines, noticeSegments } from './patch-text'

type Group = { kind: 'job'; job: string } | { kind: 'unannounced' } | { kind: 'unmatched' }

const STATUS_LABEL: Record<PatchSkill['status'], string> = {
  confirmed: '공지 · 데이터 변경',
  noticeOnly: '공지에만 있음',
  unannounced: '공지 없는 변경'
}

/** 공지에 나온 스킬을 직업별로, 데이터만 바뀐 스킬은 따로 본다(공지 기반 스킬 변경 2 · 3단계, 2026-12-26). */
export function PatchView(): React.JSX.Element {
  const [list, setList] = useState<PatchListResult>()
  const [version, setVersion] = useState<string>()
  const [detail, setDetail] = useState<PatchDetail>()
  const [error, setError] = useState<string>()
  const [group, setGroup] = useState<Group>()
  const [tooltips, setTooltips] = useState<{ result: string; files: Map<string, string> }>()

  function loadList(refresh = false): void {
    setList(undefined)
    void window.api.listPatches(refresh).then((result) => {
      setList(result)
      if (result.status === 'ok') setVersion((v) => v ?? result.patches[0]?.version)
    })
  }
  useEffect(() => loadList(), [])

  const summary: PatchSummary | undefined =
    list?.status === 'ok' ? list.patches.find((p) => p.version === version) : undefined

  useEffect(() => {
    if (!version) return
    setDetail(undefined)
    setError(undefined)
    setTooltips(undefined)
    let alive = true
    void window.api.getPatchDetail(version).then((result) => {
      if (!alive) return
      if (result.status !== 'ok') return setError(result.message)
      setDetail(result.detail)
      const first =
        result.detail.jobs.find((j) => j.skills.some((s) => s.status === 'confirmed')) ??
        result.detail.jobs[0]
      setGroup(first ? { kind: 'job', job: first.job } : { kind: 'unannounced' })
      // 같은 패치의 툴팁 결과(패치 툴팁 화면에서 만든 「KMS-이전_vs_KMS-이번」)가 있으면 붙인다.
      const server = result.detail.environment === 'test' ? 'KMST' : 'KMS'
      const name = `${server}-${result.detail.previous}_vs_${server}-${result.detail.version}`
      // compare.json이 없는 위컴알 화면 결과도 이미지 폴더 구조가 같아서 목록을 거치지 않고 바로 찾는다.
      void window.api
        .listTooltipImages(name)
        .then((images) => {
          if (alive && images.length > 0)
            setTooltips({ result: name, files: new Map(images.map((i) => [i.skillId, i.file])) })
        })
        .catch(() => undefined)
    })
    return () => {
      alive = false
    }
  }, [version])

  const skills = useMemo(() => {
    if (!detail || !group) return []
    if (group.kind === 'unannounced') return detail.unannounced
    if (group.kind === 'job') return detail.jobs.find((j) => j.job === group.job)?.skills ?? []
    return []
  }, [detail, group])

  return (
    <WorkspacePage
      title="패치 보기"
      meta={
        <span className="flex items-center gap-2">
          {list?.status === 'ok' && list.patches.length > 0 && (
            <select
              aria-label="패치 선택"
              className="rounded-app min-h-[34px] border border-app-border bg-transparent px-2"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            >
              {(['production', 'test'] as const).map((env) => {
                const own = list.patches.filter((p) => p.environment === env)
                return (
                  own.length > 0 && (
                    <optgroup key={env} label={env === 'test' ? '테섭' : '본섭'}>
                      {own.map((p) => (
                        <option key={p.version} value={p.version}>
                          {env === 'test' ? '테섭 ' : ''}
                          {p.previous} → {p.version}
                        </option>
                      ))}
                    </optgroup>
                  )
                )
              })}
            </select>
          )}
          <button
            type="button"
            className="action-icon h-8 w-8"
            aria-label="패치 목록 새로고침"
            disabled={!list}
            onClick={() => loadList(true)}
          >
            <RefreshCw size={15} />
          </button>
        </span>
      }
    >
      {!list && <p role="status">패치 목록을 읽는 중</p>}
      {list?.status === 'error' && <p role="alert">{list.message}</p>}
      {list?.status === 'ok' && list.patches.length === 0 && (
        <p>
          비교할 패치가 없습니다. 본섭은 공지와 버전 데이터가, 테섭은 버전 데이터 두 개가 있어야
          합니다.
        </p>
      )}
      {list?.status === 'ok' && list.offline && (
        <p className="text-app-muted">공지 목록을 받지 못해 저장해 둔 공지만 씁니다.</p>
      )}
      {summary?.environment === 'test' && (
        <p className="mb-3 text-app-muted">
          테섭은 공지를 맞추지 않고 데이터 변경만 직업별로 봅니다.
        </p>
      )}
      {summary && summary.notices.length > 0 && (
        <ul aria-label="이번 패치 공지" className="mb-3 text-app-muted">
          {summary.notices.map((n) => (
            <li key={n.noticeId}>
              {n.date.slice(0, 10)} · {n.title}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
      {version && !detail && !error && <p role="status">데이터 변경을 맞추는 중</p>}
      {detail && group && (
        <div className="flex min-h-0 flex-1 gap-6">
          <GroupList detail={detail} group={group} onSelect={setGroup} />
          <section aria-label="변경 스킬" className="min-w-0 flex-1 overflow-y-auto">
            {group.kind === 'unmatched' ? (
              <Unmatched detail={detail} />
            ) : skills.length === 0 ? (
              <p>없음</p>
            ) : group.kind === 'unannounced' ? (
              <Unannounced skills={skills} tooltips={tooltips} />
            ) : (
              skills.map((s) => (
                <SkillChange
                  key={s.skillId}
                  skill={s}
                  tooltips={tooltips}
                  test={detail.environment === 'test'}
                />
              ))
            )}
          </section>
        </div>
      )}
    </WorkspacePage>
  )
}

function GroupList({
  detail,
  group,
  onSelect
}: {
  detail: PatchDetail
  group: Group
  onSelect: (group: Group) => void
}): React.JSX.Element {
  const row = (key: string, label: string, count: number, active: boolean, select: () => void) => (
    <li key={key} className="border-b border-app-border">
      <button
        type="button"
        aria-current={active}
        className={
          'flex w-full items-center gap-2 py-2 text-left hover:underline ' +
          (active ? 'font-bold text-app-accent' : '')
        }
        onClick={select}
      >
        <span className="flex-1">{label}</span>
        <span className="tabular-nums text-app-muted">{count}</span>
      </button>
    </li>
  )
  if (detail.environment === 'test')
    return <TestGroupList detail={detail} group={group} row={row} onSelect={onSelect} />
  const confirmed = (skills: PatchSkill[]) => skills.filter((s) => s.status === 'confirmed').length
  const changedJobs = detail.jobs.filter((j) => confirmed(j.skills) > 0)
  const noticeOnlyJobs = detail.jobs.filter((j) => confirmed(j.skills) === 0)
  return (
    <nav aria-label="변경 묶음" className="w-60 shrink-0 overflow-y-auto">
      <h2 className="mb-1 text-app-muted">공지 · 데이터가 함께 바뀐 직업 {changedJobs.length}</h2>
      <ul>
        {changedJobs.map((j) =>
          row(j.job, j.job, confirmed(j.skills), group.kind === 'job' && group.job === j.job, () =>
            onSelect({ kind: 'job', job: j.job })
          )
        )}
      </ul>
      {noticeOnlyJobs.length > 0 && (
        <details
          className="mt-4 text-app-muted"
          open={group.kind === 'job' && noticeOnlyJobs.some((j) => j.job === group.job)}
        >
          <summary className="cursor-pointer">
            데이터 변경 없이 공지에만 나온 직업 {noticeOnlyJobs.length}
          </summary>
          <ul>
            {noticeOnlyJobs.map((j) =>
              row(j.job, j.job, j.skills.length, group.kind === 'job' && group.job === j.job, () =>
                onSelect({ kind: 'job', job: j.job })
              )
            )}
          </ul>
        </details>
      )}
      <h2 className="mb-1 mt-4 text-app-muted">공지 밖</h2>
      <ul>
        {row(
          'unannounced',
          '공지 없는 데이터 변경',
          detail.unannounced.length,
          group.kind === 'unannounced',
          () => onSelect({ kind: 'unannounced' })
        )}
        {row(
          'unmatched',
          '스킬을 못 찾은 공지 줄',
          detail.unmatched.length,
          group.kind === 'unmatched',
          () => onSelect({ kind: 'unmatched' })
        )}
      </ul>
      {detail.quietJobs.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-app-muted">
            공지 언급 없는 직업 {detail.quietJobs.length}
          </summary>
          <p className="mt-1 text-app-muted">{detail.quietJobs.join(', ')}</p>
        </details>
      )}
    </nav>
  )
}

/** 테섭: 공지가 없으니 데이터가 바뀐 직업만 줄 세운다. */
function TestGroupList({
  detail,
  group,
  row,
  onSelect
}: {
  detail: PatchDetail
  group: Group
  onSelect: (group: Group) => void
  row: (
    key: string,
    label: string,
    count: number,
    active: boolean,
    select: () => void
  ) => React.JSX.Element
}): React.JSX.Element {
  return (
    <nav aria-label="변경 묶음" className="w-60 shrink-0 overflow-y-auto">
      <h2 className="mb-1 text-app-muted">데이터가 바뀐 직업 {detail.jobs.length}</h2>
      <ul>
        {detail.jobs.map((j) =>
          row(j.job, j.job, j.skills.length, group.kind === 'job' && group.job === j.job, () =>
            onSelect({ kind: 'job', job: j.job })
          )
        )}
      </ul>
      {detail.quietJobs.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-app-muted">
            변경 없는 직업 {detail.quietJobs.length}
          </summary>
          <p className="mt-1 text-app-muted">{detail.quietJobs.join(', ')}</p>
        </details>
      )}
    </nav>
  )
}

function SkillChange({
  skill,
  tooltips,
  test = false
}: {
  skill: PatchSkill
  tooltips?: { result: string; files: Map<string, string> }
  /** 테섭은 공지가 없어 공지 상태를 쓰지 않는다 */
  test?: boolean
}): React.JSX.Element {
  const file = tooltips?.files.get(skill.skillId)
  return (
    <article
      aria-label={`${skill.name} ${skill.skillId}`}
      className="border-b border-app-border py-4"
    >
      <h3 className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-bold">{skill.name}</span>
        <span className="tabular-nums text-app-muted">{skill.skillId}</span>
        {!test && (
          <span className={skill.status === 'confirmed' ? 'text-app-accent' : 'text-app-muted'}>
            {STATUS_LABEL[skill.status]}
          </span>
        )}
        <span className="text-app-muted">{changeLabel(skill)}</span>
        {skill.invisible && <span className="text-app-muted">숨김 행</span>}
      </h3>
      {file && tooltips ? (
        <TooltipImage result={tooltips.result} file={file} alt={`${skill.name} 툴팁`} />
      ) : (
        (skill.before?.levelDesc || skill.after?.levelDesc) && <BeforeAfter skill={skill} />
      )}
      {skill.commons.length > 0 && (
        <ul aria-label="공식 변경" className="mt-2 tabular-nums text-app-muted">
          {skill.commons.map((c) => (
            <li key={c.name}>
              {c.name}: {c.before ?? '없음'} → {c.after ?? '없음'}
            </li>
          ))}
        </ul>
      )}
      {skill.notes.map((note) => (
        <ul
          key={`${note.noticeId}-${note.heading}`}
          aria-label="공지 변경 줄"
          className="mt-2 list-disc pl-5"
        >
          {note.changes.length === 0 && <li className="text-app-muted">공지에 이름만 나옴</li>}
          {note.changes.map((line) => (
            <li key={line.text}>
              {noticeSegments(line).map((seg, i) =>
                seg.kind === 'from' ? (
                  <s key={i} className="text-app-muted">
                    {seg.text}
                  </s>
                ) : seg.kind === 'to' ? (
                  <b key={i} className="text-app-accent">
                    {seg.text}
                  </b>
                ) : (
                  <span key={i}>{seg.text}</span>
                )
              )}
            </li>
          ))}
        </ul>
      ))}
    </article>
  )
}

function BeforeAfter({ skill }: { skill: PatchSkill }): React.JSX.Element {
  const column = (label: string, side: PatchSkill['before']) => (
    <div className="min-w-0 flex-1">
      <p className="text-app-muted">
        {label}
        {side?.level ? ` · ${side.level}레벨` : ''}
      </p>
      {side ? (
        descLines(side.levelDesc).map((line, i) => <p key={i}>{line}</p>)
      ) : (
        <p className="text-app-muted">없음</p>
      )}
    </div>
  )
  return (
    <div className="mt-2 flex gap-6 border-l-2 border-app-border pl-3">
      {column('변경 전', skill.before)}
      {column('변경 후', skill.after)}
    </div>
  )
}

function TooltipImage({
  result,
  file,
  alt
}: {
  result: string
  file: string
  alt: string
}): React.JSX.Element {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let alive = true
    void window.api
      .getTooltipImage(result, file)
      .then((url) => alive && setSrc(url))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [result, file])
  return (
    <div className="mt-2 overflow-x-auto">
      {src && <img src={src} alt={alt} className="max-w-none" />}
    </div>
  )
}

function Unannounced({
  skills,
  tooltips
}: {
  skills: PatchSkill[]
  tooltips?: { result: string; files: Map<string, string> }
}): React.JSX.Element {
  const [open, setOpen] = useState<string>()
  const visible = skills.filter((s) => !s.invisible).length
  return (
    <>
      <p className="mb-2 text-app-muted">
        공지에 없는데 데이터가 바뀐 스킬 {skills.length}개(보이는 행 {visible}). 내부 사본 · 더미일
        수 있어 사람이 확인합니다. 줄을 누르면 자세히 봅니다.
      </p>
      <ul aria-label="공지 없는 변경 목록">
        {skills.map((s) => (
          <li key={s.skillId} className="border-b border-app-border">
            <button
              type="button"
              aria-expanded={open === s.skillId}
              className={
                'flex w-full gap-3 py-1.5 text-left hover:underline ' +
                (s.invisible ? 'text-app-muted' : '')
              }
              onClick={() => setOpen(open === s.skillId ? undefined : s.skillId)}
            >
              <span className="w-24 shrink-0 tabular-nums">{s.skillId}</span>
              <span className="flex-1 truncate">{s.name}</span>
              <span className="text-app-muted">{changeLabel(s)}</span>
            </button>
            {open === s.skillId && <SkillChange skill={s} tooltips={tooltips} />}
          </li>
        ))}
      </ul>
    </>
  )
}

function Unmatched({ detail }: { detail: PatchDetail }): React.JSX.Element {
  return (
    <>
      <p className="mb-2 text-app-muted">
        공지의 「- 」 항목 중 skillID를 찾지 못한 줄입니다. 효과 이름 · 스킬이 아닌 항목이
        대부분입니다.
      </p>
      <ul aria-label="못 찾은 공지 줄">
        {detail.unmatched.map((m, i) => (
          <li key={i} className="flex gap-3 border-b border-app-border py-1.5">
            <span className="w-28 shrink-0 text-app-muted">{m.job ?? m.heading ?? '공통'}</span>
            <span>{m.name}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
