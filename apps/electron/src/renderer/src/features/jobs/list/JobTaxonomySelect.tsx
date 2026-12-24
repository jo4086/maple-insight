import { useState } from 'react'

import { taxonomyOptions, type TaxonomyField } from '../../../../../shared/job-taxonomy-options'
import { Select } from '../../../shared/ui/select'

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
      <span className={`block ${className}`}>
        <Select
          aria-label={label ?? name}
          size="sm"
          className="w-full"
          disabled={disabled}
          value={value}
          onChange={(next) => {
            if (next === addValue) setAdding(true)
            else onChange(next)
          }}
          options={[
            { value: '', label: placeholder },
            ...(value && !options.some((option) => optionValue(option) === value)
              ? [{ value, label: value }]
              : []),
            ...options.map((option) => ({ value: optionValue(option), label: option.label })),
            { value: addValue, label: `+ 새 ${name} 추가…`, disabled: !taxonomy.catalog }
          ]}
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
