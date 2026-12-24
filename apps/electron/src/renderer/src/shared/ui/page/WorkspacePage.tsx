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

/** 제목 옆 페이지 탭(스킬 묶음의 후보·묶음…, 5차 스킬의 구분 등). */
export function PageTabs({
  name,
  tabs,
  active,
  onSelect
}: {
  name: string
  tabs: PageTab[]
  active?: string
  onSelect: (id: string) => void
}): React.JSX.Element {
  return (
    <div role="tablist" aria-label={name} className="page-tabs">
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === active}
          className="page-tab"
          onClick={() => onSelect(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
