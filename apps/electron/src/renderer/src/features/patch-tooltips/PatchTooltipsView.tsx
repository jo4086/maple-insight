import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react'
import { useContext, useEffect, useMemo, useState } from 'react'

import type {
  TooltipClient,
  TooltipImage,
  TooltipKind,
  TooltipResultSummary,
  TooltipRunProgress
} from '../../../../shared/patch-tooltips'
import type { JobGroup } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import { WorkspaceContext } from '../../app/WorkspaceContext'
import { WorkspacePage } from '../../shared/ui/page'
import { UnderlineTabs } from '../../shared/ui/tabs'

import { groupTooltips, jobIdOf, type SkillInfo } from './tooltip-groups'
import { progressText, suggestName } from './tooltip-text'

const KIND_LABEL: Record<TooltipKind, string> = { changed: '변경', added: '추가', removed: '삭제' }
const KINDS: TooltipKind[] = ['changed', 'added', 'removed']

/** 두 클라이언트의 스킬 변경 툴팁 PNG를 만들고 본다(tools/maple-tooltip-compare, 2026-12-26). */
export function PatchTooltipsView(): React.JSX.Element {
  const [outputRoot, setOutputRoot] = useState('')
  const [older, setOlder] = useState<TooltipClient>()
  const [newer, setNewer] = useState<TooltipClient>()
  const [name, setName] = useState('')
  const [nameEdited, setNameEdited] = useState(false)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<TooltipRunProgress>()
  const [error, setError] = useState<string>()
  const [results, setResults] = useState<TooltipResultSummary[]>()
  const [selected, setSelected] = useState<string>()

  function loadResults(): void {
    setResults(undefined)
    window.api
      .listTooltipResults()
      .then((list) => {
        setResults(list)
        setSelected((current) => current ?? list[0]?.name)
      })
      .catch((e: Error) => {
        setResults([])
        setError(e.message)
      })
  }

  useEffect(() => {
    void window.api.getTooltipSettings().then((s) => setOutputRoot(s.outputRoot))
    loadResults()
    return window.api.onTooltipCompareProgress(setProgress)
  }, [])

  useEffect(() => {
    if (!nameEdited) setName(suggestName(older, newer))
  }, [older, newer, nameEdited])

  async function pick(set: (client: TooltipClient) => void): Promise<void> {
    setError(undefined)
    try {
      const client = await window.api.pickTooltipClient()
      if (client) set(client)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function run(): Promise<void> {
    if (!older || !newer || !name) return
    setRunning(true)
    setError(undefined)
    setProgress(undefined)
    try {
      const summary = await window.api.runTooltipCompare({
        oldFolder: older.folder,
        newFolder: newer.folder,
        name
      })
      setSelected(summary.name)
      // 같은 비교를 실수로 다시 돌리지 않도록 고른 폴더를 비운다.
      setOlder(undefined)
      setNewer(undefined)
      setNameEdited(false)
      loadResults()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
      setProgress(undefined)
    }
  }

  const ratio =
    progress?.phase === 'compare' && progress.total ? (progress.done ?? 0) / progress.total : null

  return (
    <WorkspacePage
      title="패치 툴팁"
      meta={<span className="text-app-muted">저장 위치 {outputRoot}</span>}
    >
      <section aria-labelledby="tooltip-new" className="border-b border-app-border pb-4">
        <h2 id="tooltip-new" className="mb-2 font-bold">
          새로 만들기
        </h2>
        <p className="mb-3 text-app-muted">
          두 클라이언트 폴더를 고르면 바뀐 스킬의 툴팁을 위컴알과 같은 그림으로 만듭니다. 클라이언트
          폴더는 Patcher.log와 Data 폴더가 있는 곳입니다(예: D:\Game\MapleT, 백업
          E:\MapleArchive\KMST\1.2.192). 테섭은 패치 전에 폴더를 백업해 두어야 이전 버전과 비교할 수
          있습니다.
        </p>
        <ClientRow
          label="이전 클라이언트"
          client={older}
          disabled={running}
          onPick={() => void pick(setOlder)}
        />
        <ClientRow
          label="이번 클라이언트"
          client={newer}
          disabled={running}
          onPick={() => void pick(setNewer)}
        />
        {older && newer && older.label === newer.label && (
          <p role="note" className="py-2 text-app-danger">
            두 클라이언트가 같은 버전({older.label})으로 읽혔습니다. Patcher.log가 갱신되지 않았을
            수 있으니 폴더를 확인하고 결과 이름을 고쳐 주세요.
          </p>
        )}
        <div className="flex items-center gap-3 py-2">
          <label htmlFor="tooltip-name" className="w-32 shrink-0">
            결과 이름
          </label>
          <input
            id="tooltip-name"
            className="rounded-app min-h-[38px] flex-1 border border-app-border bg-transparent px-3"
            value={name}
            disabled={running}
            onChange={(e) => {
              setName(e.target.value)
              setNameEdited(true)
            }}
          />
          <button
            type="button"
            className="action-primary"
            disabled={running || !older || !newer || !name}
            onClick={() => void run()}
          >
            {running ? '만드는 중' : '만들기'}
          </button>
        </div>
        {running && (
          <div role="status" className="py-2">
            <p className="tabular-nums">{progress ? progressText(progress) : '준비 중'}</p>
            {ratio !== null && (
              <div className="rounded-app mt-1 h-1.5 bg-app-border">
                <div className="h-full bg-app-accent" style={{ width: `${ratio * 100}%` }} />
              </div>
            )}
            <p className="mt-1 text-app-muted">한 번에 1~2분쯤 걸립니다.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="py-2 text-app-danger">
            {error}
          </p>
        )}
      </section>

      <section aria-labelledby="tooltip-results" className="flex min-h-0 flex-1 flex-col pt-4">
        <div className="mb-2 flex items-center gap-2">
          <h2 id="tooltip-results" className="font-bold">
            결과
          </h2>
          <button
            type="button"
            className="action-icon h-8 w-8"
            aria-label="결과 새로고침"
            disabled={!results}
            onClick={loadResults}
          >
            <RefreshCw size={15} />
          </button>
        </div>
        {!results && <p role="status">결과를 읽는 중</p>}
        {results?.length === 0 && <p>아직 만든 결과가 없습니다.</p>}
        {results && results.length > 0 && (
          <>
            <ul aria-label="결과 목록" className="mb-3">
              {results.map((r) => (
                <li key={r.name} className="border-b border-app-border">
                  <button
                    type="button"
                    aria-current={r.name === selected}
                    className={
                      'flex w-full items-center gap-4 py-2 text-left hover:underline ' +
                      (r.name === selected ? 'font-bold text-app-accent' : '')
                    }
                    onClick={() => setSelected(r.name)}
                  >
                    <span className="flex-1">{r.name}</span>
                    <span className="tabular-nums text-app-muted">
                      변경 {r.changed} · 추가 {r.added} · 삭제 {r.removed}
                    </span>
                    {r.createdAt && (
                      <time dateTime={r.createdAt} className="tabular-nums text-app-muted">
                        {r.createdAt.slice(0, 10)}
                      </time>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {selected && <ResultImages key={selected} name={selected} />}
          </>
        )}
      </section>
    </WorkspacePage>
  )
}

function ClientRow({
  label,
  client,
  disabled,
  onPick
}: {
  label: string
  client?: TooltipClient
  disabled: boolean
  onPick: () => void
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 border-b border-app-border py-2">
      <span className="w-32 shrink-0">{label}</span>
      <span className="min-w-0 flex-1">
        {client ? (
          <>
            <b>{client.label}</b>
            <span className="ml-2 break-all text-app-muted">{client.folder}</span>
            {client.reason && (
              <span className="block text-app-muted">버전을 읽지 못함: {client.reason}</span>
            )}
          </>
        ) : (
          <span className="text-app-muted">고르지 않음</span>
        )}
      </span>
      <button type="button" className="action-secondary" disabled={disabled} onClick={onPick}>
        폴더 고르기
      </button>
    </div>
  )
}

function ResultImages({ name }: { name: string }): React.JSX.Element {
  const [images, setImages] = useState<TooltipImage[]>()
  const [kind, setKind] = useState<TooltipKind>('changed')
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<TooltipImage>()
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState<string>()
  // 작업 버전이 없으면(테스트 · 단독 화면) 직업 묶음 없이 파일 이름의 직업 표기로만 묶는다
  const currentVersion = useContext(WorkspaceContext)?.version.currentVersion
  const [jobGroups, setJobGroups] = useState<JobGroup[]>([])
  const [skills, setSkills] = useState<ReadonlyMap<string, SkillInfo>>(new Map())
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    window.api
      .listTooltipImages(name)
      .then(setImages)
      .catch((e: Error) => setFailed(e.message))
  }, [name])

  // 직업 묶음 · 스킬 이름은 현재 작업 버전의 데이터에서 읽는다(없으면 스킬 ID만 보인다)
  useEffect(() => {
    if (!images?.length || !currentVersion) return
    let alive = true
    const jobIds = [...new Set(images.map((i) => jobIdOf(i.skillId)))]
    void Promise.all([
      window.api.listSkillJobs(currentVersion).catch(() => null),
      // 데이터에 없는 jobID(5차 공용 등)가 섞이면 요청 전체가 실패하므로 직업마다 따로 읽는다
      Promise.all(
        jobIds.map((jobId) =>
          window.api
            .listSkillData({ version: currentVersion, jobIds: [jobId] })
            .catch((): SkillSummary[] => [])
        )
      ).then((lists) => lists.flat())
    ]).then(([jobs, list]) => {
      if (!alive) return
      setJobGroups(jobs?.jobGroups ?? [])
      setSkills(new Map(list.map((s) => [s.skillId, { name: s.skillName, hyper: !!s.hyper }])))
    })
    return () => {
      alive = false
    }
  }, [images, currentVersion])

  const shown = useMemo(() => {
    const q = query.trim()
    return (images ?? []).filter(
      (i) =>
        i.kind === kind &&
        (!q ||
          i.skillId.includes(q) ||
          (i.job ?? '').includes(q) ||
          (skills.get(i.skillId)?.name ?? '').includes(q))
    )
  }, [images, kind, query, skills])

  const groups = useMemo(() => groupTooltips(shown, jobGroups, skills), [shown, jobGroups, skills])
  // 검색 중에는 찾은 직업을 모두 펼친다
  const searching = query.trim() !== ''
  const toggle = (job: string): void =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(job)) next.delete(job)
      else next.add(job)
      return next
    })

  useEffect(() => {
    setCurrent((c) => (c && shown.some((i) => i.file === c.file) ? c : shown[0]))
  }, [shown])

  useEffect(() => {
    setSrc(undefined)
    if (!current) return
    let alive = true
    window.api
      .getTooltipImage(name, current.file)
      .then((url) => alive && setSrc(url))
      .catch((e: Error) => alive && setFailed(e.message))
    return () => {
      alive = false
    }
  }, [name, current])

  if (failed) return <p role="alert">{failed}</p>
  if (!images) return <p role="status">이미지 목록을 읽는 중</p>
  const count = (k: TooltipKind) => images.filter((i) => i.kind === k).length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-4">
        <UnderlineTabs
          name="변경 구분"
          tabs={KINDS.map((k) => ({ id: k, label: `${KIND_LABEL[k]} ${count(k)}` }))}
          active={kind}
          onSelect={setKind}
        />
        <input
          type="search"
          aria-label="스킬 ID · 이름 · 직업 찾기"
          placeholder="스킬 ID · 이름 · 직업"
          className="rounded-app ml-auto min-h-[34px] w-56 border border-app-border bg-transparent px-3"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="mt-2 flex min-h-0 flex-1 gap-4">
        {/* 직업 아코디언: 직업(부모) → 차수 머리 → 스킬 ID · 이름(자식). 부모와 자식은 테두리 · 배경으로 나눈다 */}
        <div
          aria-label="스킬 목록"
          className="grid w-80 shrink-0 content-start gap-1.5 overflow-y-auto pr-1"
        >
          {groups.length === 0 && <p className="py-2 text-app-muted">없음</p>}
          {groups.map((group) => {
            const expanded = searching || open.has(group.job)
            return (
              <section key={group.job} className="rounded-app border border-app-border">
                <button
                  type="button"
                  aria-expanded={expanded}
                  className={
                    'flex w-full items-center gap-2 px-3 py-2 text-left font-bold hover:bg-app-surface-hover ' +
                    (expanded ? 'border-b border-app-border bg-app-surface-2' : '')
                  }
                  onClick={() => toggle(group.job)}
                >
                  {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  <span className="min-w-0 flex-1 truncate">{group.job}</span>
                  <span className="text-caption font-normal tabular-nums text-app-muted">
                    {group.count}
                  </span>
                </button>
                {expanded && (
                  <ul className="m-0 list-none p-0">
                    {group.stages.map((stage) => (
                      <li key={stage.stage}>
                        {stage.label && (
                          <div className="border-b border-app-border bg-app-surface-2/60 px-3 py-1 text-caption font-semibold text-app-muted">
                            {stage.label}
                          </div>
                        )}
                        <ul className="m-0 list-none p-0">
                          {stage.items.map((i) => (
                            <li key={i.file} className="border-b border-app-border last:border-b-0">
                              <button
                                type="button"
                                aria-current={i.file === current?.file}
                                className={
                                  'flex w-full gap-3 py-1.5 pr-3 pl-6 text-left tabular-nums hover:bg-app-surface-hover ' +
                                  (i.file === current?.file
                                    ? 'bg-app-accent-bg font-bold text-app-accent'
                                    : '')
                                }
                                onClick={() => setCurrent(i)}
                              >
                                <span className="w-20 shrink-0 font-mono text-caption leading-5">
                                  {i.skillId}
                                </span>
                                <span className="min-w-0 truncate">{i.name ?? '—'}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
        <figure className="min-w-0 flex-1 overflow-auto">
          {current && (
            <figcaption className="mb-2 text-app-muted">
              {current.skillId}
              {skills.has(current.skillId) ? ` ${skills.get(current.skillId)?.name}` : ''}
              {current.job ? ` · ${current.job}` : ''} · {KIND_LABEL[current.kind]}
              {current.kind === 'changed' ? ' (왼쪽 이전 · 오른쪽 이번)' : ''}
            </figcaption>
          )}
          {src && <img src={src} alt={`스킬 ${current?.skillId} 툴팁`} className="max-w-none" />}
        </figure>
      </div>
    </div>
  )
}
