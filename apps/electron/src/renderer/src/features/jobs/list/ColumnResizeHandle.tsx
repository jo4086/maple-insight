type Props = {
  label: string
  width: number
  onBegin: () => void
  /** Total pointer movement since `onBegin`, in px. */
  onResize: (delta: number) => void
  onReset: () => void
}

const KEY_STEP = 10

/** Divider on a header cell's right edge: drag, arrow keys, or double-click to reset. */
export function ColumnResizeHandle({
  label,
  width,
  onBegin,
  onResize,
  onReset
}: Props): React.JSX.Element {
  return (
    <span
      aria-label={`${label} 열 너비`}
      aria-orientation="vertical"
      aria-valuenow={Math.round(width)}
      className="group absolute top-0 right-0 z-1 flex h-full w-2 cursor-col-resize touch-none justify-end outline-none"
      role="separator"
      tabIndex={0}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        onBegin()
        onResize(event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP)
      }}
      onPointerDown={(event) => {
        event.preventDefault()
        const handle = event.currentTarget
        const startX = event.clientX
        handle.setPointerCapture(event.pointerId)
        onBegin()
        const move = (moveEvent: PointerEvent) => onResize(moveEvent.clientX - startX)
        const end = () => {
          handle.removeEventListener('pointermove', move)
          handle.removeEventListener('pointerup', end)
          handle.removeEventListener('pointercancel', end)
          document.body.style.cursor = ''
        }
        document.body.style.cursor = 'col-resize'
        handle.addEventListener('pointermove', move)
        handle.addEventListener('pointerup', end)
        handle.addEventListener('pointercancel', end)
      }}
    >
      <span className="h-full w-px bg-app-border group-hover:w-0.5 group-hover:bg-app-accent group-focus-visible:w-0.5 group-focus-visible:bg-app-accent" />
    </span>
  )
}
