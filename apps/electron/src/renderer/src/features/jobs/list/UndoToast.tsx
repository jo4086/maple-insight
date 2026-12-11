export function UndoToast({
  message,
  onUndo
}: {
  message: string
  onUndo: () => void
}): React.JSX.Element {
  return (
    <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-app-border-strong bg-app-surface px-3 py-2 text-small whitespace-nowrap shadow-lg">
      <span role="status">{message} ·</span>
      <button className="action-secondary" type="button" onClick={onUndo}>
        되돌리기
      </button>
    </div>
  )
}
