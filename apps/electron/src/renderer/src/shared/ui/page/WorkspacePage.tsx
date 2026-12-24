/**
 * 작업 화면 틀. 제목 줄(제목 · 페이지 탭 · 오른쪽 정보) 아래에 내용이 화면 높이를 채운다.
 * 스타일: styles/components/page.css
 */
export function WorkspacePage({
  title,
  tabs,
  meta,
  children
}: {
  title: React.ReactNode
  /** PageTabs */
  tabs?: React.ReactNode
  /** 오른쪽 끝(버전 등) */
  meta?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="workspace-page">
      <div className="workspace-page-header">
        <h2 className="workspace-page-title">{title}</h2>
        {tabs}
        {meta !== undefined && <span className="workspace-page-meta">{meta}</span>}
      </div>
      {children}
    </section>
  )
}

export type PageTab = { id: string; label: React.ReactNode }

/** 폴더형 탭(공용): 제목 옆 페이지 탭(코어 점검 구분 등), 스킬 목록 차수 탭(size sm). */
export function PageTabs({
  name,
  tabs,
  active,
  onSelect,
  size = 'md',
  className = ''
}: {
  name: string
  tabs: PageTab[]
  active?: string
  onSelect: (id: string) => void
  /** sm: 좁은 탭(스킬 목록 차수 0차~6차) */
  size?: 'md' | 'sm'
  className?: string
}): React.JSX.Element {
  return (
    <div role="tablist" aria-label={name} className={'page-tabs ' + className}>
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          role="tab"
          type="button"
          aria-selected={id === active}
          className={size === 'sm' ? 'page-tab page-tab-sm' : 'page-tab'}
          onClick={() => onSelect(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
