import { ChevronDown } from 'lucide-react'
import { useState } from 'react'

import { taxonomyOptions, type TaxonomyField } from '../../../../../shared/job-taxonomy-options'

import { AddTaxonomyOptionDialog } from './AddTaxonomyOptionDialog'
import type { useJobCatalog } from './use-job-catalog'

export type JobTaxonomyCatalog = Pick<ReturnType<typeof useJobCatalog>, 'catalog' | 'addOption'> &
  Partial<Pick<ReturnType<typeof useJobCatalog>, 'databaseTaxonomy'>>

type Props = {
  field: TaxonomyField
  taxonomy: JobTaxonomyCatalog
  value: string
  onChange: (value: string) => void
  className: string
  disabled?: boolean
  placeholder?: string
  label?: string
}

const addValue = ':add-taxonomy-option:'

export function JobTaxonomySelect({
  field,
  taxonomy,
  value,
  onChange,
  className,
  disabled,
  placeholder = '선택 안 함',
  label
}: Props): React.JSX.Element {
  const [adding, setAdding] = useState(false)
  const name = field === 'race' ? '종족' : '소속'
  const options = taxonomyOptions(field, taxonomy.catalog, taxonomy.databaseTaxonomy?.[field])
  // Drafts and promoted classes already store affiliation labels.
  const optionValue = (option: { key: string; label: string }): string =>
    field === 'race' ? option.key : option.label

  return (
    <>
      <span className={`group relative block ${className}`}>
        <select
          aria-label={label ?? name}
          className="h-8 w-full appearance-none rounded-sm border border-app-border bg-app-input pr-9 pl-3 text-body disabled:opacity-50"
          disabled={disabled}
          value={value}
          onChange={(event) => {
            if (event.target.value === addValue) setAdding(true)
            else onChange(event.target.value)
          }}
        >
          <option value="">{placeholder}</option>
          {value && !options.some((option) => optionValue(option) === value) && (
            <option value={value}>{value}</option>
          )}
          {options.map((option) => (
            <option key={option.key} value={optionValue(option)}>
              {option.label}
            </option>
          ))}
          <option value={addValue} disabled={!taxonomy.catalog}>
            + 새 {name} 추가…
          </option>
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-app-muted group-hover:text-app-text group-focus-within:text-app-text"
          size={15}
        />
      </span>
      {adding && (
        <AddTaxonomyOptionDialog
          label={name}
          options={options}
          onClose={() => setAdding(false)}
          onAdd={async (option) => {
            await taxonomy.addOption(field, option)
            onChange(optionValue(option))
          }}
        />
      )}
    </>
  )
}
