import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  validateTaxonomyOption,
  type TaxonomyOption
} from '../../../../../shared/job-taxonomy-options'
import { getErrorMessage } from '../../../shared/lib/error-message'

type Props = {
  label: string
  options: TaxonomyOption[]
  onAdd: (option: TaxonomyOption) => Promise<void>
  onClose: () => void
}

export function AddTaxonomyOptionDialog({
  label,
  options,
  onAdd,
  onClose
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorsId = useId()
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const errors = validateTaxonomyOption({ key, label: name }, options)
  const fieldClass = 'w-full rounded-app border border-app-border bg-app-input px-2 py-1.5'

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    nameInput.current?.focus()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return createPortal(
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={errorsId}
      className="m-auto w-80 rounded-app border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!saving) onClose()
      }}
    >
      <h2 id={titleId} className="section-title mb-4">
        새 {label} 추가
      </h2>
      <form
        className="grid gap-3 text-small"
        onSubmit={async (event) => {
          event.preventDefault()
          event.stopPropagation()
          if (saving || errors.length) return
          setSaving(true)
          setError('')
          try {
            await onAdd({ key, label: name.trim() })
            onClose()
          } catch (caught) {
            setError(getErrorMessage(caught))
            setSaving(false)
          }
        }}
      >
        <label>
          표시명
          <input
            ref={nameInput}
            className={fieldClass}
            value={name}
            disabled={saving}
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
          />
        </label>
        <label>
          key
          <input
            className={fieldClass}
            placeholder="예: half-demon"
            value={key}
            disabled={saving}
            onChange={(event) => {
              setKey(event.target.value)
              setError('')
            }}
          />
        </label>
        <ul id={errorsId} aria-live="polite" className="text-app-danger">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
          {error && <li>{error}</li>}
        </ul>
        <div className="flex justify-end gap-2">
          <button className="action-secondary" type="button" disabled={saving} onClick={onClose}>
            취소
          </button>
          <button className="action-primary" type="submit" disabled={saving || errors.length > 0}>
            추가
          </button>
        </div>
      </form>
    </dialog>,
    document.body
  )
}
