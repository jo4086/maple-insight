import { ArrowUp } from 'lucide-react'

type Props = {
  count: number
  promoteAction?: { run: () => void; disabled: boolean }
  onClear: () => void
  hiddenActions?: { onHide: () => void; onShow: () => void; disabled: boolean }
}

export function BulkActionBar({
  count,
  onClear,
  hiddenActions,
  promoteAction
}: Props): React.JSX.Element | null {
  if (!count) return null
  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-app-border bg-app-accent-bg px-2 py-2 text-small">
      <span aria-live="polite" className="mr-1 font-semibold">
        {count}개 선택
      </span>
      {hiddenActions && (
        <>
          <button
            className="action-secondary"
            disabled={hiddenActions.disabled}
            type="button"
            onClick={hiddenActions.onHide}
          >
            숨기기
          </button>
          <button
            className="action-secondary"
            disabled={hiddenActions.disabled}
            type="button"
            onClick={hiddenActions.onShow}
          >
            보이기
          </button>
        </>
      )}
      {promoteAction && (
        <button
          className="action-secondary"
          disabled={promoteAction.disabled}
          type="button"
          onClick={promoteAction.run}
        >
          <ArrowUp aria-hidden="true" size={16} /> 올리기
        </button>
      )}
      <button className="action-secondary" type="button" onClick={onClear}>
        선택 해제
      </button>
    </div>
  )
}
