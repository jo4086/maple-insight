type Props = {
  label: string
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  onChange: () => void
}

export function RowCheckbox({
  label,
  checked,
  indeterminate = false,
  disabled,
  onChange
}: Props): React.JSX.Element {
  return (
    <input
      aria-label={label}
      checked={checked}
      className="h-4 w-4 align-middle accent-app-accent"
      disabled={disabled}
      ref={(input) => {
        if (input) input.indeterminate = indeterminate
      }}
      type="checkbox"
      onChange={onChange}
    />
  )
}
