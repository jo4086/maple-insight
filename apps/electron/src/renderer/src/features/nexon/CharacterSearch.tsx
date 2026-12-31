import { Maximize2, Minimize2, Minus, Plus, RefreshCw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  docsUrl,
  summarize,
  type Snapshot,
  type HistoryItem,
  type Entry
} from '../../../../shared/character-search'
import type { ApiItem } from '../../../../shared/gear-tooltip'
import { EquipmentList } from '../equipment/tooltip/EquipmentList'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'

const ZOOM_MIN = 0.5
const ZOOM_MAX = 2
const clampZoom = (value: number): number =>
  Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value)) * 10) / 10

/**
 * API 문서(넥슨 사이트)를 iframe으로 본다.
 * - 확대 · 축소: Ctrl+휠, Ctrl+0(되돌리기), − · + 버튼. iframe에 CSS zoom을 준다.
 * - 전체 화면: 버튼 또는 Ctrl+Shift+F로 문서가 앱 창을 꽉 채우고, Esc로 돌아온다.
 * 다른 사이트 iframe 안의 입력은 화면 코드가 못 받으므로 메인 프로세스가 넘겨 준다(window.api.view).
 */
export function ApiDocs(): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const view = window.api.view
    const offs = [
      view.on('zoom', (direction) =>
        setZoom((z) => clampZoom(z + (direction === 'in' ? 0.1 : -0.1)))
      ),
      view.on('zoom-reset', () => setZoom(1)),
      view.on('fullscreen', () => setFull((value) => !value)),
      view.on('escape', () => setFull(false))
    ]
    return () => offs.forEach((off) => off())
  }, [])

  const controls = (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        className="action-icon h-8 w-8"
        aria-label="축소"
        title="축소 (Ctrl+휠)"
        onClick={() => setZoom((z) => clampZoom(z - 0.1))}
      >
        <Minus size={15} />
      </button>
      <button
        type="button"
        className="h-8 min-w-14 rounded-app border border-app-border px-2 text-small tabular-nums"
        aria-label="확대 비율 되돌리기"
        title="100%로 (Ctrl+0)"
        onClick={() => setZoom(1)}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        type="button"
        className="action-icon h-8 w-8"
        aria-label="확대"
        title="확대 (Ctrl+휠)"
        onClick={() => setZoom((z) => clampZoom(z + 0.1))}
      >
        <Plus size={15} />
      </button>
      <button
        type="button"
        className="action-secondary ml-2 inline-flex items-center gap-1.5"
        title={full ? '원래대로 (Esc)' : '전체 화면 (Ctrl+Shift+F)'}
        onClick={() => setFull((value) => !value)}
      >
        {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        {full ? '원래대로 (Esc)' : '전체 화면'}
      </button>
    </span>
  )

  const frame = (
    <iframe
      className="min-h-0 w-full flex-1 border-0"
      // zoom은 iframe 안 문서를 통째로 키운다(칸 크기 %는 zoom 영향을 받지 않아 그대로 꽉 찬다)
      style={{ zoom }}
      title="메이플스토리 Open API"
      src={docsUrl}
      sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
    />
  )

  return (
    <WorkspacePage
      title="API 문서"
      meta={
        <span className="inline-flex flex-wrap items-center gap-3">
          {docsUrl}
          <button
            className="action-secondary"
            onClick={() => void window.api.character.open(docsUrl).catch(() => setFailed(true))}
          >
            외부 브라우저로 열기
          </button>
          {!full && controls}
        </span>
      }
    >
      {failed && <p role="alert">문서를 열지 못했습니다.</p>}
      {full ? (
        <div className="fixed inset-0 z-[60] flex flex-col bg-app-bg">
          <div className="flex shrink-0 items-center justify-end gap-2 border-b border-app-border px-3 py-1.5">
            {controls}
          </div>
          <div className="flex min-h-0 flex-1 flex-col">{frame}</div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">{frame}</div>
      )}
    </WorkspacePage>
  )
}

const tokenPattern = /("(?:\\.|[^"\\])*":?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/g

function tokenColor(token: string): string {
  return token.endsWith(':')
    ? 'text-app-info'
    : token.startsWith('"')
      ? 'text-app-accent'
      : token === 'null'
        ? 'text-app-muted'
        : token === 'true' || token === 'false'
          ? 'text-app-danger'
          : 'text-app-warning'
}

const jsonOf = (entry: Entry): string =>
  JSON.stringify('data' in entry ? entry.data : entry, null, 2)

/** 대소문자를 무시한 일치 위치(겹치지 않게). */
function findAll(text: string, query: string): number[] {
  if (!query) return []
  const hay = text.toLowerCase()
  const needle = query.toLowerCase()
  const found: number[] = []
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length))
    found.push(at)
  return found
}

/**
 * 색 구분 + 검색 표시. 일치 구간은 토큰 경계를 넘을 수 있어서 글자 위치 기준으로 자른다.
 * active번째 일치에 data-active를 붙여 스크롤 대상으로 쓴다.
 */
function highlight(json: string, query: string, active: number): React.ReactNode[] {
  const matches = findAll(json, query)
  const marks = new Map<number, number>() // 글자 위치 → 일치 번호
  for (const [n, at] of matches.entries())
    for (let i = at; i < at + query.length; i++) marks.set(i, n)
  const out: React.ReactNode[] = []
  let key = 0
  let offset = 0
  for (const [index, token] of json.split(tokenPattern).entries()) {
    const color = index % 2 === 0 ? '' : tokenColor(token)
    // 토큰을 일치 여부가 바뀌는 지점에서 나눈다.
    let from = 0
    while (from < token.length) {
      const n = marks.get(offset + from)
      let to = from + 1
      while (to < token.length && marks.get(offset + to) === n) to++
      const text = token.slice(from, to)
      if (n === undefined)
        out.push(
          color ? (
            <span key={key++} className={color}>
              {text}
            </span>
          ) : (
            text
          )
        )
      else
        out.push(
          <mark
            key={key++}
            data-match={n}
            data-active={n === active || undefined}
            className={
              (n === active
                ? 'bg-app-warning text-app-bg outline outline-app-warning'
                : 'bg-app-warning-bg text-app-text') + ' rounded-app'
            }
          >
            {text}
          </mark>
        )
      from = to
    }
    offset += token.length
  }
  return out
}

function JsonView({
  entry,
  query,
  active
}: {
  entry: Entry
  query: string
  active: number
}): React.JSX.Element {
  const [feedback, setFeedback] = useState('')
  const json = jsonOf(entry)
  const content = useMemo(() => highlight(json, query, active), [json, query, active])
  const pre = useRef<HTMLPreElement>(null)
  useEffect(() => {
    pre.current?.querySelector('[data-active]')?.scrollIntoView?.({ block: 'center' })
  }, [content])
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-app-border p-2">
        <span>HTTP {entry.status || '응답 없음'}</span>
        <span>
          {feedback}{' '}
          <button
            className="action-secondary"
            onClick={() =>
              void navigator.clipboard.writeText(json).then(
                () => setFeedback('복사됨'),
                () => setFeedback('복사 실패')
              )
            }
          >
            복사
          </button>
        </span>
      </div>
      <pre
        ref={pre}
        className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] select-text"
      >
        {content}
      </pre>
    </div>
  )
}
const row =
  'block w-full rounded-app border-b border-app-border p-2 text-left hover:bg-app-surface-2 aria-pressed:bg-app-accent-bg aria-pressed:text-app-accent'
function summary(item: ReturnType<typeof summarize>): string {
  return [
    item.world,
    item.job,
    item.level !== null ? 'Lv. ' + item.level : '',
    new Date(item.fetchedAt).toLocaleString('ko-KR')
  ]
    .filter(Boolean)
    .join(' · ')
}
function Results({ snapshot }: { snapshot: Snapshot }): React.JSX.Element {
  const [equipment, showEquipment] = useState(false)
  const entry = snapshot.responses['character/item-equipment']
  const items =
    entry && 'data' in entry
      ? (entry.data as { item_equipment?: ApiItem[] } | null)?.item_equipment
      : null
  const names = Object.keys(snapshot.responses)
  const [selected, select] = useState(names[0])
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const current = snapshot.responses[selected]
  // 엔드포인트별 일치 개수(목록 표시와 다음 엔드포인트로 넘어가기에 쓴다)
  const counts = useMemo(
    () =>
      new Map(
        Object.entries(snapshot.responses).map(([name, entry]) => [
          name,
          findAll(jsonOf(entry), query).length
        ])
      ),
    [snapshot, query]
  )
  const total = counts.get(selected) ?? 0
  // Ctrl+F: 검색창을 열고 입력에 초점, Esc: 닫기
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        showEquipment(false)
        setSearching(true)
        requestAnimationFrame(() => input.current?.select())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  /** 다음(+1) · 이전(-1) 일치. 이 엔드포인트 끝을 넘으면 일치가 있는 다음 엔드포인트로 간다. */
  function step(direction: 1 | -1): void {
    const next = active + direction
    if (next >= 0 && next < total) return setActive(next)
    for (let i = 1; i <= names.length; i++) {
      const at = names.indexOf(selected) + direction * i
      const name = names[((at % names.length) + names.length) % names.length]
      const count = counts.get(name) ?? 0
      if (!count) continue
      select(name)
      setActive(direction === 1 ? 0 : count - 1)
      return
    }
  }
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <div className="border-b border-app-border p-3">
        <strong>{snapshot.characterName}</strong> · {summary(summarize(snapshot))}
      </div>
      {Array.isArray(items) && (
        <div className="flex border-b border-app-border px-2 pt-2">
          <PageTabs
            name="결과 보기"
            size="sm"
            tabs={[
              { id: 'json', label: `API 응답 (${names.length})` },
              { id: 'equipment', label: `장비 (${items.length})` }
            ]}
            active={equipment ? 'equipment' : 'json'}
            onSelect={(id) => showEquipment(id === 'equipment')}
          />
        </div>
      )}
      {equipment && Array.isArray(items) ? (
        <EquipmentList items={items} />
      ) : (
        <>
          {searching && (
            <div className="flex items-center gap-2 border-b border-app-border p-2 text-small">
              <input
                ref={input}
                aria-label="JSON 검색"
                className="w-72 rounded-app border border-app-border bg-app-input px-2 py-1"
                placeholder="JSON 검색 (Enter 다음 · Shift+Enter 이전 · Esc 닫기)"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setActive(0)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    step(event.shiftKey ? -1 : 1)
                  } else if (event.key === 'Escape') {
                    setSearching(false)
                    setQuery('')
                  }
                }}
              />
              <span role="status" aria-label="검색 결과" className="text-app-muted">
                {query
                  ? (total ? active + 1 : 0) +
                    '/' +
                    total +
                    ' · 전체 ' +
                    [...counts.values()].reduce((a, b) => a + b, 0) +
                    '개'
                  : ''}
              </span>
              <button className="action-secondary" onClick={() => step(-1)} disabled={!query}>
                이전
              </button>
              <button className="action-secondary" onClick={() => step(1)} disabled={!query}>
                다음
              </button>
              <button
                className="action-secondary"
                onClick={() => {
                  setSearching(false)
                  setQuery('')
                }}
              >
                닫기
              </button>
            </div>
          )}
          <div className="flex min-h-0 flex-1">
            <div className="w-56 shrink-0 overflow-auto border-r border-app-border font-mono text-xs">
              {Object.entries(snapshot.responses).map(([name, entry]) => {
                const count = counts.get(name) ?? 0
                return (
                  <button
                    className={row + ' break-all' + (query && !count ? ' opacity-40' : '')}
                    key={name}
                    title={name}
                    aria-pressed={selected === name}
                    onClick={() => {
                      select(name)
                      setActive(0)
                    }}
                  >
                    {'error' in entry && <span className="text-app-danger">실패 </span>}
                    {name.replace('?character_skill_grade=', ' · ')}
                    {query && count > 0 && <span className="ml-1 text-app-warning">({count})</span>}
                  </button>
                )
              })}
            </div>
            {current && <JsonView key={selected} entry={current} query={query} active={active} />}
          </div>
        </>
      )}
    </section>
  )
}
export function CharacterSearch(): React.JSX.Element {
  const api = window.api.character
  const [items, setItems] = useState<HistoryItem[]>([])
  const [filter, setFilter] = useState('')
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void api.history().then(
      (list) => {
        if (active) setItems(list)
      },
      () => {
        if (active) setError('히스토리를 읽지 못했습니다.')
      }
    )
    return () => {
      active = false
    }
  }, [api])
  /**
   * 새로고침: 같은 닉네임을 다시 조회해 새 기록을 저장하고, 성공하면 이전 기록을 휴지통으로 보낸다(교체).
   * 닉네임 입력으로 조회하면 이전 기록은 그대로 두고 하나 더 생긴다.
   */
  async function refresh(item: HistoryItem): Promise<void> {
    if (await run({ name: item.characterName })) await remove(item, false)
  }
  async function run(input: { name: string } | { file: string }): Promise<boolean> {
    setBusy(true)
    setError('')
    const unsubscribe = api.onProgress(setProgress)
    try {
      if ('file' in input) {
        setSnapshot(await api.read(input.file))
        return true
      }
      const result = await api.search(input.name)
      if ('message' in result) {
        setError(result.message)
        return false
      }
      setSnapshot(result.snapshot)
      setItems(await api.history())
      return true
    } catch {
      setError('조회 결과를 저장하거나 읽지 못했습니다.')
      return false
    } finally {
      unsubscribe()
      setProgress('')
      setBusy(false)
    }
  }
  /** 기록을 휴지통으로 보낸다. 보고 있던 결과면 오른쪽도 비운다. */
  async function remove(item: HistoryItem, clear = true): Promise<void> {
    if (clear) setError('')
    try {
      await api.remove(item.file)
      if (clear && snapshot?.fetchedAt === item.fetchedAt) setSnapshot(undefined)
      setItems(await api.history())
    } catch {
      setError('기록을 지우지 못했습니다.')
    }
  }
  const visible = items.filter((item) =>
    item.characterName.toLowerCase().includes(filter.trim().toLowerCase())
  )
  return (
    <WorkspacePage title="캐릭터 검색">
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-64 shrink-0 flex-col border-r border-app-border">
          <form
            className="flex gap-2 py-3 pr-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy)
                void run({ name: String(new FormData(event.currentTarget).get('nickname')) })
            }}
          >
            <input
              className="field-input min-w-0 flex-1"
              aria-label="닉네임"
              placeholder="닉네임"
              name="nickname"
              required
              maxLength={12}
            />
            <button className="action-primary" disabled={busy}>
              조회
            </button>
          </form>
          <div role="status" className="break-all text-app-info">
            {progress}
          </div>
          {error && (
            <p role="alert" className="text-app-danger">
              {error}
            </p>
          )}
          <label className="flex flex-col gap-2 border-y border-app-border py-3 pr-3">
            히스토리
            <input
              className="field-input"
              placeholder="닉네임 검색"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </label>
          <div className="min-h-0 overflow-auto">
            {visible.map((item) => (
              <div key={item.file} className="relative">
                <button
                  className={row + ' pr-7'}
                  disabled={busy}
                  aria-pressed={snapshot?.fetchedAt === item.fetchedAt}
                  onClick={() => void run({ file: item.file })}
                >
                  <strong>{item.characterName}</strong> · 성공 {item.success} · 실패 {item.failed}
                  <span className="block text-xs leading-5 text-app-muted">{summary(item)}</span>
                </button>
                <button
                  className="absolute top-1.5 right-1 grid size-5 place-items-center rounded-app text-app-muted hover:bg-app-surface-2 hover:text-app-danger"
                  aria-label={item.characterName + ' 기록 닫기'}
                  title="기록 닫기(휴지통으로 이동)"
                  disabled={busy}
                  onClick={() => void remove(item)}
                >
                  <X size={12} />
                </button>
                <button
                  className="absolute right-1 bottom-1.5 grid size-5 place-items-center rounded-app text-app-muted hover:bg-app-surface-2 hover:text-app-accent"
                  aria-label={item.characterName + ' 다시 조회'}
                  title="다시 조회해서 이 기록을 교체"
                  disabled={busy}
                  onClick={() => void refresh(item)}
                >
                  <RefreshCw size={12} />
                </button>
              </div>
            ))}
            {!visible.length && <p className="py-3 text-app-muted">조회 기록이 없습니다.</p>}
          </div>
        </aside>
        {snapshot ? (
          <Results key={snapshot.fetchedAt} snapshot={snapshot} />
        ) : (
          <p className="m-auto text-app-muted">닉네임을 조회하거나 히스토리에서 선택하세요.</p>
        )}
      </div>
    </WorkspacePage>
  )
}
