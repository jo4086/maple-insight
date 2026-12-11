import { useRef } from 'react'

const tabs = [
  { id: 'formal', label: '정식 직업' },
  { id: 'unclassified', label: '미분류' }
] as const

export type JobDataTab = (typeof tabs)[number]['id']

export function JobDataTabs({
  active,
  counts,
  onChange
}: {
  active: JobDataTab
  counts: Record<JobDataTab, number>
  onChange: (tab: JobDataTab) => void
}): React.JSX.Element {
  const buttons = useRef<Partial<Record<JobDataTab, HTMLButtonElement>>>({})

  return (
    <div aria-label="직업 분류" className="flex gap-2" role="tablist">
      {tabs.map(({ id, label }) => (
        <button
          aria-controls={`job-data-panel-${id}`}
          aria-selected={active === id}
          className={`border-b-2 px-3 py-2 text-small font-semibold ${active === id ? 'border-app-accent text-app-accent' : 'border-transparent text-app-muted hover:text-app-text'}`}
          id={`job-data-tab-${id}`}
          key={id}
          ref={(button) => {
            if (button) buttons.current[id] = button
          }}
          role="tab"
          tabIndex={active === id ? 0 : -1}
          type="button"
          onClick={() => onChange(id)}
          onKeyDown={(event) => {
            let next: JobDataTab
            switch (event.key) {
              case 'ArrowLeft':
              case 'ArrowRight':
                next = id === 'formal' ? 'unclassified' : 'formal'
                break
              case 'Home':
                next = 'formal'
                break
              case 'End':
                next = 'unclassified'
                break
              default:
                return
            }
            event.preventDefault()
            onChange(next)
            buttons.current[next]?.focus({ preventScroll: true })
          }}
        >
          {label} ({counts[id]})
        </button>
      ))}
    </div>
  )
}
