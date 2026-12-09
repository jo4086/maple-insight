type Props = {
  count: number
  onClear: () => void
  hiddenActions?: { onHide: () => void; onShow: () => void; disabled: boolean }
}

export function BulkActionBar({ count, onClear, hiddenActions }: Props): React.JSX.Element | null {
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
      <button className="action-secondary" type="button" onClick={onClear}>
        선택 해제
      </button>
    </div>
  )
}
