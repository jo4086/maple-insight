import { useEffect, useMemo, useState } from 'react'

import {
  docsUrl,
  summarize,
  type Snapshot,
  type HistoryItem,
  type Entry
} from '../../../../shared/character-search'
import { WorkspacePage } from '../../shared/ui/page'

export function ApiDocs(): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  return (
    <WorkspacePage
      title="API 문서"
      meta={
        <>
          {docsUrl}{' '}
          <button
            className="action-secondary ml-3"
            onClick={() => void window.api.character.open(docsUrl).catch(() => setFailed(true))}
          >
            외부 브라우저로 열기
          </button>
        </>
      }
    >
      {failed && <p role="alert">문서를 열지 못했습니다.</p>}
      <iframe
        className="min-h-0 w-full flex-1 border-0"
        title="메이플스토리 Open API"
        src={docsUrl}
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
      />
    </WorkspacePage>
  )
}

function highlight(json: string): React.ReactNode {
  return json
    .split(/("(?:\\.|[^"\\])*":?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/g)
    .map((token, index) => {
      if (index % 2 === 0) return token
      const color = token.endsWith(':')
        ? 'text-app-info'
        : token.startsWith('"')
          ? 'text-app-accent'
          : token === 'null'
            ? 'text-app-muted'
            : token === 'true' || token === 'false'
              ? 'text-app-danger'
              : 'text-app-warning'
      return (
        <span key={index} className={color}>
          {token}
        </span>
      )
    })
}

function JsonView({ entry }: { entry: Entry }): React.JSX.Element {
  const [feedback, setFeedback] = useState('')
  const json = JSON.stringify('data' in entry ? entry.data : entry, null, 2)
  const content = useMemo(() => highlight(json), [json])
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
      <pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs leading-5 select-text">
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
  const [selected, select] = useState(Object.keys(snapshot.responses)[0])
  const current = snapshot.responses[selected]
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <div className="border-b border-app-border p-3">
        <strong>{snapshot.characterName}</strong> · {summary(summarize(snapshot))}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-56 shrink-0 overflow-auto border-r border-app-border font-mono text-xs">
          {Object.entries(snapshot.responses).map(([name, entry]) => (
            <button
              className={row + ' break-all'}
              key={name}
              title={name}
              aria-pressed={selected === name}
              onClick={() => select(name)}
            >
              {'error' in entry && <span className="text-app-danger">실패 </span>}
              {name.replace('?character_skill_grade=', ' · ')}
            </button>
          ))}
        </div>
        {current && <JsonView key={selected} entry={current} />}
      </div>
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
  async function run(input: { name: string } | { file: string }): Promise<void> {
    setBusy(true)
    setError('')
    const unsubscribe = api.onProgress(setProgress)
    try {
      if ('file' in input) {
        setSnapshot(await api.read(input.file))
        return
      }
      const result = await api.search(input.name)
      if ('message' in result) {
        setError(result.message)
        return
      }
      setSnapshot(result.snapshot)
      setItems(await api.history())
    } catch {
      setError('조회 결과를 저장하거나 읽지 못했습니다.')
    } finally {
      unsubscribe()
      setProgress('')
      setBusy(false)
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
              <button
                className={row}
                key={item.file}
                disabled={busy}
                aria-pressed={snapshot?.fetchedAt === item.fetchedAt}
                onClick={() => void run({ file: item.file })}
              >
                <strong>{item.characterName}</strong> · 성공 {item.success} · 실패 {item.failed}
                <span className="block text-xs leading-5 text-app-muted">{summary(item)}</span>
              </button>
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
