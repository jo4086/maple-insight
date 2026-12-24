export function ResultToolbar({
  query,
  onQuery,
  currentPage,
  total,
  totalPages,
  onPage,
  placeholder = '식별자, 변경·미변경 필드 또는 값 검색'
}: {
  query: string
  onQuery: (query: string) => void
  currentPage: number
  total: number
  totalPages: number
  onPage: (page: number) => void
  placeholder?: string
}): React.JSX.Element {
  return (
    <div className="shrink-0 border-b border-app-border bg-app-surface p-4">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid min-w-0 flex-1 gap-1 text-caption text-app-muted">
          결과 검색
          <input
            className="h-9 min-w-0 rounded-app border border-app-border bg-app-input px-2 text-small text-app-text outline-none focus:border-app-accent"
            value={query}
            onChange={(event) => {
              onQuery(event.target.value)
              onPage(1)
            }}
            placeholder={placeholder}
          />
        </label>
        <div className="flex shrink-0 flex-wrap items-center gap-2 text-small">
          <button
            className="action-secondary"
            disabled={currentPage <= 1}
            onClick={() => onPage(currentPage - 1)}
          >
            이전
          </button>
          <span className="whitespace-nowrap text-app-muted" aria-live="polite">
            {currentPage} / {totalPages} 페이지 · {total.toLocaleString('ko-KR')}건
          </span>
          <button
            className="action-secondary"
            disabled={currentPage >= totalPages}
            onClick={() => onPage(currentPage + 1)}
          >
            다음
          </button>
        </div>
      </div>
    </div>
  )
}
