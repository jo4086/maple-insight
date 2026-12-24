export function UndoToast({
  message,
  onUndo,
  onClose
}: {
  message: string
  onUndo: () => void
  onClose?: () => void
}): React.JSX.Element {
  return (
    <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-app border border-app-border-strong bg-app-surface px-3 py-2 text-small whitespace-nowrap shadow-lg">
      <span role="status">{message} ·</span>
      <button className="action-secondary" type="button" onClick={onUndo}>
        되돌리기
      </button>
      {onClose && (
        <button
          className="px-1 text-app-muted hover:text-app-text"
          type="button"
          aria-label="알림 닫기"
          onClick={onClose}
        >
          ✕
        </button>
      )}
    </div>
  )
}
