export function SlideToggle({
  options,
  value,
  onChange,
  label
}: {
  options: { key: string; label: string }[]
  value: string
  onChange: (key: string) => void
  label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="relative grid grid-flow-col auto-cols-fr rounded-app border border-app-border"
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-app bg-app-accent-bg transition-transform"
        style={{
          width: 100 / options.length + '%',
          transform: 'translateX(' + options.findIndex((o) => o.key === value) * 100 + '%)'
        }}
      />
      {options.map((o) => (
        <button
          type="button"
          key={o.key}
          className="relative px-3 py-1 whitespace-nowrap aria-pressed:font-bold aria-pressed:text-app-accent"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
