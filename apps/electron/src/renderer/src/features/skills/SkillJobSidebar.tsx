import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { JobDataSnapshot, JobGroup } from '../../../../shared/job-data'
import { builtInAffiliations } from '../../../../shared/job-taxonomy-options'

type SkillJobSidebarProps = {
  jobs: JobDataSnapshot | null
  jobError: string
  selectedGroup: JobGroup | null
  onSelectGroup: (group: JobGroup, stage?: string) => void
}

const OTHER = '__other'
const affiliationOf = (group: JobGroup) =>
  group.source === 'taxonomy' || !group.affiliation ? OTHER : group.affiliation

/**
 * 직업 선택: 위 단계는 소속군, 그 아래 직업. 차수는 스킬 목록의 차수 탭에서 고른다.
 * 고른 직업의 소속군은 늘 펼쳐 두고, 다른 소속군은 마우스를 올리면 아코디언으로 펼친다.
 * 검색 중에는 소속군 없이 맞는 직업만 보인다.
 */
export function SkillJobSidebar({
  jobs,
  jobError,
  selectedGroup,
  onSelectGroup
}: SkillJobSidebarProps): React.JSX.Element {
  const [jobSearch, setJobSearch] = useState('')
  const [hovered, setHovered] = useState<string | null>(null)

  const sections = useMemo(() => {
    const labels = new Map<string, string>([
      ...builtInAffiliations.map((o) => [o.key, o.label] as const),
      ...(jobs?.taxonomy?.affiliation ?? []).map((o) => [o.key, o.label] as const)
    ])
    const order = [...labels.keys()]
    const byKey = new Map<string, JobGroup[]>()
    for (const group of jobs?.jobGroups ?? []) {
      const key = affiliationOf(group)
      byKey.set(key, [...(byKey.get(key) ?? []), group])
    }
    const rank = (key: string) =>
      key === OTHER ? 1e9 : order.indexOf(key) < 0 ? 1e8 : order.indexOf(key)
    return [...byKey]
      .sort(([a], [b]) => rank(a) - rank(b))
      .map(([key, groups]) => ({
        key,
        label: key === OTHER ? '기타' : (labels.get(key) ?? key),
        groups
      }))
  }, [jobs])

  const query = jobSearch.trim().toLocaleLowerCase()
  const searched = query
    ? (jobs?.jobGroups ?? []).filter(
        (group) =>
          group.representativeName.toLocaleLowerCase().includes(query) ||
          group.representativeJobId.includes(query)
      )
    : null
  const selectedSection = selectedGroup ? affiliationOf(selectedGroup) : null

  const jobItem = (group: JobGroup) => {
    const selected = selectedGroup?.representativeJobId === group.representativeJobId
    return (
      <button
        aria-current={selected ? 'true' : undefined}
        className={`block w-full truncate border-0 py-2 pr-3 pl-6 text-left text-small ${selected ? 'bg-app-surface-2 font-bold text-app-text shadow-[inset_3px_0_0_var(--color-app-text)]' : 'bg-transparent text-app-muted hover:bg-app-surface-hover hover:text-app-text'}`}
        key={group.representativeJobId}
        type="button"
        onClick={() => onSelectGroup(group)}
      >
        {group.representativeName}
      </button>
    )
  }

  return (
    <aside
      aria-label="직업 선택"
      className="flex min-w-0 flex-col border-r border-app-border py-4 max-[767px]:border-r-0 max-[767px]:border-b"
    >
      <h1 className="m-0 px-3 text-body font-bold">직업 선택</h1>
      <label className="relative mx-3 mt-4 block">
        <span className="sr-only">직업 검색</span>
        <input
          className="h-9 w-full rounded-lg border border-app-border-strong bg-app-input pr-9 pl-3 text-small"
          placeholder="직업 검색..."
          value={jobSearch}
          onChange={(event) => setJobSearch(event.target.value)}
        />
        <Search aria-hidden="true" className="absolute top-2.5 right-3 text-app-muted" size={15} />
      </label>
      {jobError && (
        <p className="text-small text-app-danger" role="alert">
          {jobError}
        </p>
      )}
      {!jobs && !jobError && <p className="text-small text-app-muted">직업을 불러오는 중입니다.</p>}
      <div
        className="mt-4 grid max-h-[calc(100vh-220px)] content-start overflow-y-auto border-t border-app-border [scrollbar-gutter:stable] max-[767px]:max-h-52"
        onMouseLeave={() => setHovered(null)}
      >
        {searched
          ? searched.map(jobItem)
          : sections.map((section) => {
              const open = section.key === selectedSection || section.key === hovered
              // 직업이 하나뿐인 소속군(초월자=제로 등)은 소속군 대신 직업 이름을 탭으로 두고 펼치지 않는다.
              const only = section.groups.length === 1 ? section.groups[0] : null
              const headerClass = `flex w-full items-center gap-2 border-0 border-b border-app-border px-3 py-2.5 text-left text-body font-semibold ${section.key === selectedSection ? 'bg-app-border text-app-text' : 'bg-transparent text-app-muted hover:bg-app-surface-hover hover:text-app-text'}`
              if (only)
                return (
                  <button
                    aria-current={section.key === selectedSection ? 'true' : undefined}
                    className={headerClass}
                    data-affiliation={section.key}
                    key={section.key}
                    type="button"
                    onClick={() => onSelectGroup(only)}
                    onMouseEnter={() => setHovered(null)}
                  >
                    <span className="min-w-0 flex-1 truncate">{only.representativeName}</span>
                  </button>
                )
              return (
                <div
                  data-affiliation={section.key}
                  key={section.key}
                  onMouseEnter={() => setHovered(section.key)}
                >
                  <button
                    aria-controls={`skill-affiliation-${section.key}`}
                    aria-expanded={open}
                    className={headerClass}
                    type="button"
                    onClick={() =>
                      setHovered(open && section.key !== selectedSection ? null : section.key)
                    }
                    onFocus={() => setHovered(section.key)}
                  >
                    <span className="min-w-0 flex-1 truncate">{section.label}</span>
                    <span className="text-caption font-normal text-app-muted">
                      {section.groups.length}
                    </span>
                  </button>
                  <div
                    className="grid border-b border-app-border py-1"
                    hidden={!open}
                    id={`skill-affiliation-${section.key}`}
                  >
                    {section.groups.map(jobItem)}
                  </div>
                </div>
              )
            })}
      </div>
    </aside>
  )
}
