import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'

import type { ApiDocCheckResult, ApiDocLog } from '../../../../shared/api-docs'
import {
  apiNoticeBoardUrl,
  apiNoticePageUrl,
  type ApiNoticeCheckResult
} from '../../../../shared/api-notices'

const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR')
const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

/**
 * 넥슨 Open API 변경 사항(사용자 요청 2027-01-02): 공지사항(메이플스토리 분류) 목록과 OpenAPI 문서 변경 기록.
 * 자동 확인은 앱을 켤 때 · 6시간마다(useApiDocsNotice), 여기서는 버튼으로 바로 확인한다.
 */
export function ApiChangesView(): React.JSX.Element {
  const [notices, setNotices] = useState<ApiNoticeCheckResult | null>(null)
  const [log, setLog] = useState<ApiDocLog | null>(null)
  const [docs, setDocs] = useState<ApiDocCheckResult | null>(null)
  const [busy, setBusy] = useState<'notices' | 'docs' | null>(null)

  const loadNotices = useCallback(async () => {
    setBusy('notices')
    setNotices(await window.api.checkApiNotices())
    setBusy(null)
  }, [])
  const checkDocs = async () => {
    setBusy('docs')
    setDocs(await window.api.checkApiDocs())
    setLog(await window.api.apiDocsLog())
    setBusy(null)
  }
  useEffect(() => {
    void loadNotices()
    void window.api.apiDocsLog().then(setLog)
  }, [loadNotices])

  return (
    <div className="grid max-w-5xl gap-8">
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-body font-semibold">공지사항 · 메이플스토리</h2>
          <button
            type="button"
            className="action-secondary inline-flex items-center gap-1.5"
            disabled={busy !== null}
            onClick={() => void loadNotices()}
          >
            <RefreshCw size={14} className={busy === 'notices' ? 'animate-spin' : ''} />
            새로고침
          </button>
          <a
            className="inline-flex items-center gap-1 text-small text-app-accent"
            href={apiNoticeBoardUrl}
            target="_blank"
            rel="noreferrer"
          >
            공지 페이지 <ExternalLink size={13} />
          </a>
          {notices?.status === 'ok' && (
            <span className="text-caption text-app-muted">확인 {dateText(notices.checkedAt)}</span>
          )}
        </div>
        {notices?.status === 'error' && (
          <p className="text-small text-app-danger">{notices.message}</p>
        )}
        {notices?.status === 'ok' && (
          <ul className="border-t border-app-border">
            {notices.notices.map((n) => (
              <li key={n.id} className="flex items-center gap-3 border-b border-app-border py-2.5">
                <span className="w-24 shrink-0 text-caption tabular-nums text-app-muted">
                  {new Date(n.createdAt).toLocaleDateString('ko-KR')}
                </span>
                <span className="flex shrink-0 gap-1">
                  {n.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-app border border-app-border px-1.5 text-caption text-app-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </span>
                <a
                  className="min-w-0 truncate text-small hover:text-app-accent"
                  href={apiNoticePageUrl(n.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {n.title}
                </a>
                {notices.fresh.includes(n.id) && (
                  <span className="shrink-0 text-caption font-semibold text-app-accent">
                    새 공지
                  </span>
                )}
                {day(n.modifiedAt) !== day(n.createdAt) && (
                  <span className="ml-auto shrink-0 text-caption text-app-muted">
                    수정 {new Date(n.modifiedAt).toLocaleDateString('ko-KR')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-body font-semibold">API 문서 변경</h2>
          <button
            type="button"
            className="action-primary inline-flex items-center gap-1.5"
            disabled={busy !== null}
            onClick={() => void checkDocs()}
          >
            <RefreshCw size={14} className={busy === 'docs' ? 'animate-spin' : ''} />
            전체 API 확인
          </button>
          <span className="text-caption text-app-muted">
            마지막 확인{' '}
            {dateText(docs?.status === 'ok' ? docs.checkedAt : (log?.checkedAt ?? null))}
          </span>
        </div>
        {docs && (
          <p
            className={
              'text-small ' + (docs.status === 'error' ? 'text-app-danger' : 'text-app-muted')
            }
          >
            {docs.status === 'error'
              ? docs.message
              : docs.baseline
                ? '처음 확인이라 지금 문서를 기준으로 저장했습니다.'
                : docs.changes.length
                  ? `바뀐 카테고리 ${docs.changes.length}개를 찾았습니다.`
                  : '바뀐 문서가 없습니다.'}
          </p>
        )}
        <p className="text-caption text-app-muted">
          카테고리 8개의 OpenAPI YAML 파일 이름(수정 시각 포함)이 바뀐 것만 받아, 경로 · 매개변수 ·
          enum · 응답 필드를 비교합니다. 앱을 켤 때와 6시간마다 자동으로도 확인합니다.
        </p>
        {log && !log.changes.length && (
          <p className="text-small text-app-muted">아직 감지한 변경이 없습니다.</p>
        )}
        {!!log?.changes.length && (
          <ul className="border-t border-app-border">
            {log.changes.map((c, i) => (
              <li key={i} className="grid gap-1 border-b border-app-border py-2.5">
                <div className="flex items-center gap-3 text-small">
                  <span className="w-36 shrink-0 text-caption tabular-nums text-app-muted">
                    {dateText(c.detectedAt)}
                  </span>
                  <span className="font-semibold">[{c.kind}]</span>
                  <span>{c.category}</span>
                  <span className="text-caption text-app-muted">{c.fileName}</span>
                </div>
                {!!c.lines.length && (
                  <ul className="grid gap-0.5 pl-[9.75rem] font-mono text-caption text-app-muted">
                    {c.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
