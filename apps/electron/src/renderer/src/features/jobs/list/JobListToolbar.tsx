import { Search } from 'lucide-react'

import {
  builtInAffiliations,
  type CustomTaxonomyOption
} from '../../../../../shared/job-taxonomy-options'
import { classGroups, emptyJobFilters, type JobFilters } from '../job-model'

type Props = {
  filters: JobFilters
  customAffiliations?: CustomTaxonomyOption[]
  onFiltersChange: (filters: JobFilters) => void
  searchOnly?: boolean
  searchPlaceholder?: string
  hiddenCount: number
  showHidden: boolean
  onShowHiddenChange: (checked: boolean) => void
}

export function JobListToolbar({
  filters,
  customAffiliations = [],
  onFiltersChange,
  searchOnly = false,
  searchPlaceholder = '직업명 검색...',
  hiddenCount,
  showHidden,
  onShowHiddenChange
}: Props): React.JSX.Element {
  return (
    <div className="grid gap-2 border-b border-app-border pb-3 text-small text-app-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="relative min-w-0 flex-1 basis-44 md:max-w-80">
          <span className="sr-only">직업 검색</span>
          <input
            className="h-9 w-full rounded-md border border-app-border-strong bg-app-input pr-9 pl-3 text-app-text"
            placeholder={searchPlaceholder}
            value={filters.search}
            onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
          />
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-3"
            size={16}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            checked={showHidden}
            className="h-4 w-4 accent-app-accent"
            type="checkbox"
            onChange={(event) => onShowHiddenChange(event.target.checked)}
          />
          숨김 항목 보기 ({hiddenCount})
        </label>
        {!searchOnly && (
          <button
            className="action-secondary"
            type="button"
            onClick={() => onFiltersChange(emptyJobFilters())}
          >
            초기화
          </button>
        )}
      </div>
      {!searchOnly &&
        (
          [
            ['직업군', 'classGroups', classGroups],
            [
              '소속',
              'affiliations',
              [...builtInAffiliations, ...customAffiliations].map(({ label }) => label)
            ]
          ] as const
        ).map(([label, key, options]) => (
          <div
            aria-label={label}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5"
            key={key}
            role="group"
          >
            <span className="field-label w-12 shrink-0">{label}</span>
            {options.map((option) => (
              <label className="flex items-center gap-1.5" key={option}>
                <input
                  checked={filters[key].includes(option)}
                  className="h-4 w-4 accent-app-accent"
                  type="checkbox"
                  onChange={(event) =>
                    onFiltersChange({
                      ...filters,
                      [key]: event.target.checked
                        ? [...filters[key], option]
                        : filters[key].filter((value) => value !== option)
                    })
                  }
                />
                {option}
              </label>
            ))}
          </div>
        ))}
    </div>
  )
}
