import { Select } from '../../shared/ui/select'

export function VersionSelect({
  label,
  value,
  versions,
  excludedVersion,
  onChange,
  emptyLabel = '버전 없음',
  compact = false
}: {
  label: string
  value: string
  versions: string[]
  excludedVersion?: string
  onChange: (version: string) => void
  emptyLabel?: string
  compact?: boolean
}): React.JSX.Element {
  return (
    <label className={compact ? 'flex items-center gap-2' : 'grid min-w-[150px] gap-1.5'}>
      <span className={compact ? 'text-micro font-semibold text-app-muted' : 'field-label'}>
        {label}
      </span>
      <Select
        size={compact ? 'sm' : 'lg'}
        mono
        className={compact ? 'w-[112px]' : 'w-full'}
        value={value}
        disabled={versions.length === 0}
        onChange={onChange}
        options={[
          ...(versions.length === 0 ? [{ value: '', label: emptyLabel }] : []),
          ...(versions.length > 0 && value === ''
            ? [{ value: '', label: '버전 선택', disabled: true }]
            : []),
          ...versions.map((version) => ({
            value: version,
            label: version,
            disabled: version === excludedVersion
          }))
        ]}
      />
    </label>
  )
}
