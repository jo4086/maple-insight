import { UnderlineTabs } from '../../shared/ui/tabs'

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
  return (
    <UnderlineTabs
      active={active}
      idPrefix="job-data-tab"
      name="직업 분류"
      panelPrefix="job-data-panel"
      tabs={tabs.map(({ id, label }) => ({ id, label: `${label} (${counts[id]})` }))}
      onSelect={onChange}
    />
  )
}
