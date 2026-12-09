type Props = {
  jobId: string
  jobName: string
  expanded?: boolean
  disabled?: boolean
  hidden?: boolean
  labels?: readonly string[]
}

export function JobRowName({
  jobId,
  jobName,
  expanded,
  disabled,
  hidden,
  labels
}: Props): React.JSX.Element {
  return (
    <button
      aria-expanded={expanded}
      aria-label={`${jobName} ${jobId}`}
      className={`block w-full min-w-0 text-left font-semibold hover:text-app-accent disabled:cursor-not-allowed disabled:opacity-50 ${hidden ? 'line-through' : ''}`}
      disabled={disabled}
      title={disabled ? '현재 버전의 편집 작업본을 사용할 수 없습니다' : jobName}
      type="button"
    >
      <span className="block truncate">{jobName}</span>
      {labels?.map((label) => (
        <span
          className="block truncate text-caption font-normal text-app-muted"
          key={label}
          title={label}
        >
          {label}
        </span>
      ))}
    </button>
  )
}
