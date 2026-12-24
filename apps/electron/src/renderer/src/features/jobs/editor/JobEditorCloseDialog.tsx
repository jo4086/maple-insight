import { useEffect, useId, useRef } from 'react'

type Props = {
  saving: boolean
  onSave: () => void
  onDiscard: () => void
  onCancel: () => void
}

export function JobEditorCloseDialog({
  saving,
  onSave,
  onDiscard,
  onCancel
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    cancel.current?.focus()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-[min(94vw,28rem)] rounded-app border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <h2 className="section-title" id={titleId}>
        저장하지 않은 변경이 있습니다.
      </h2>
      <div className="mt-4 flex justify-end gap-2">
        <button className="action-primary" type="button" disabled={saving} onClick={onSave}>
          저장
        </button>
        <button className="action-secondary" type="button" disabled={saving} onClick={onDiscard}>
          버리고 종료
        </button>
        <button className="action-secondary" ref={cancel} type="button" onClick={onCancel}>
          취소
        </button>
      </div>
    </dialog>
  )
}
