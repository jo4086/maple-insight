import { useEffect, useRef, useState } from 'react'

import type { JobDbPreview } from '../../../../shared/job-db'
import { getErrorMessage } from '../../shared/lib/error-message'

const labels = {
  class: '새 직업',
  attachment: '전직 편입',
  deactivation: '직업 내리기',
  fields: '필드 변경',
  affiliation: '새 소속',
  race: '새 종족',
  weapon: '새 무기',
  conflict: 'DB revision 충돌',
  'key-change': 'Key 변경',
  confirmation: '정식 확정',
  unconfirmation: '확정 해제',
  'confirmation-error': '정식 확정 오류'
}

export function JobDbChanges({
  fallbackCount,
  dataRevision,
  disabled,
  onApplied
}: {
  fallbackCount: number
  dataRevision: object
  disabled: boolean
  onApplied: () => Promise<void>
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const [count, setCount] = useState<number | null>(null)
  const [preview, setPreview] = useState<JobDbPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    void window.api.previewJobDb().then(
      ({ changes }) => {
        if (active) setCount(changes.length)
      },
      () => {
        if (active) setCount(null)
      }
    )
    return () => {
      active = false
    }
  }, [dataRevision, fallbackCount])

  useEffect(() => {
    if (preview) dialog.current?.showModal()
  }, [preview])

  const open = async (): Promise<void> => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const next = await window.api.previewJobDb()
      setCount(next.changes.length)
      if (next.changes.length) setPreview(next)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const close = (): void => {
    dialog.current?.close()
    setPreview(null)
    setError('')
  }

  const apply = async (): Promise<void> => {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      const { count } = await window.api.applyJobDb(preview.hash)
      close()
      setCount(0)
      setSuccess(`DB에 ${count}건을 반영했습니다.`)
      await onApplied()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const pending = count ?? fallbackCount
  return (
    <>
      {pending > 0 && (
        <div className="my-3 flex items-center justify-between gap-3 border-y border-app-border py-2">
          <p role="status">DB 반영 대기 {pending}건</p>
          <button
            type="button"
            className="action-primary"
            disabled={busy || disabled}
            onClick={() => void open()}
          >
            DB 반영
          </button>
        </div>
      )}
      {success && (
        <p className="my-3 text-small" role="status">
          {success}
        </p>
      )}
      {!preview && error && (
        <p className="my-3 text-small text-app-danger" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <dialog
          ref={dialog}
          aria-labelledby="job-db-preview-title"
          className="m-auto w-[min(36rem,92vw)] rounded-app border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
          onCancel={(event) => {
            event.preventDefault()
            if (!busy) close()
          }}
        >
          <h2 className="section-title" id="job-db-preview-title">
            DB 반영 미리보기
          </h2>
          <ul className="my-3 max-h-[55vh] divide-y divide-app-border overflow-y-auto border-y border-app-border">
            {preview.changes.map(({ kind, name, details }, index) => (
              <li key={index} className="py-3">
                <p className="font-medium">
                  {labels[kind]} · {name}
                </p>
                {!!details.length && (
                  <dl className="mt-1 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-small">
                    {details.map(({ field, before, after }) => (
                      <div key={field} className="contents">
                        <dt className="text-app-muted">{field}</dt>
                        <dd className="break-words">
                          {before !== undefined && `${before || '—'} → `}
                          {after || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
          {error && (
            <p className="mb-3 text-small text-app-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button className="action-secondary" type="button" disabled={busy} onClick={close}>
              취소
            </button>
            <button
              className="action-primary"
              type="button"
              disabled={
                busy ||
                preview.changes.some(
                  ({ kind }) => kind === 'conflict' || kind === 'confirmation-error'
                )
              }
              onClick={() => void apply()}
            >
              반영 확인
            </button>
          </div>
        </dialog>
      )}
    </>
  )
}
