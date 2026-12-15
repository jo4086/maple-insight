import { classGroups } from './job-model'

export function ClassGroupPicker({
  value,
  onChange,
  disabled,
  compact = false
}: {
  value: string[]
  onChange: (value: string[]) => void
  disabled?: boolean
  // Single line for the narrow detail panel so inline edit keeps row heights.
  compact?: boolean
}): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label="직업군"
      className={compact ? 'flex flex-nowrap gap-x-2' : 'flex flex-wrap gap-x-3 gap-y-1'}
    >
      {classGroups.map((label) => (
        <label
          className={`flex items-center whitespace-nowrap text-small ${compact ? 'gap-1' : 'gap-1.5'}`}
          key={label}
        >
          <input
            type="checkbox"
            className="accent-app-accent"
            checked={value.includes(label)}
            disabled={disabled}
            onChange={(event) =>
              onChange(
                event.target.checked ? [...value, label] : value.filter((item) => item !== label)
              )
            }
          />
          {label}
        </label>
      ))}
    </div>
  )
}
