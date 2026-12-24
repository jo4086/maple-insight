import { useEffect, useId, useMemo, useRef, useState } from 'react'

import type { JobDataSnapshot } from '../../../../../shared/job-data'
import { editableJobGroup } from '../job-model'

import { filterLoadableJobs } from './job-load-filter'

type Props = {
  snapshot: JobDataSnapshot | null
  loading: boolean
  error: string
  currentJobId: string
  onClose: () => void
  onConfirm: (jobId: string) => void
}

const rowClass = 'grid grid-cols-[7rem_minmax(0,1fr)] gap-3 px-3 py-2'

export function JobLoadDialog({
  snapshot,
  loading,
  error,
  currentJobId,
  onClose,
  onConfirm
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(currentJobId)
  const jobs = useMemo(
    () =>
      snapshot?.jobGroups.filter(
        (group) => editableJobGroup(snapshot, group.representativeJobId) === group
      ) ?? [],
    [snapshot]
  )
  const rows = filterLoadableJobs(jobs, query)
  const selectedId = rows.find(
    ({ representativeJobId }) => representativeJobId === selection
  )?.representativeJobId
  const tabStopId = selectedId ?? rows[0]?.representativeJobId

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    search.current?.focus()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="m-auto max-h-[85vh] w-[min(94vw,32rem)] overflow-y-auto rounded-app border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 className="section-title mb-4" id={titleId}>
        직업 불러오기
      </h2>
      <input
        ref={search}
        type="search"
        className="mb-3 w-full rounded-app border border-app-border bg-app-input px-3 py-2 text-small"
        aria-label="jobID 또는 직업명 검색"
        placeholder="jobID 또는 직업명 검색"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div
        className={`${rowClass} border-b border-app-border text-small font-semibold text-app-muted`}
      >
        <span>jobID</span>
        <span>직업명</span>
      </div>
      <div role="listbox" aria-labelledby={titleId} className="max-h-72 overflow-y-auto text-small">
        {rows.map(({ representativeJobId: jobId, representativeName }, index) => (
          <div
            key={jobId}
            role="option"
            aria-selected={jobId === selectedId}
            tabIndex={jobId === tabStopId ? 0 : -1}
            className={`${rowClass} cursor-pointer border-b border-app-border outline-offset-[-2px] hover:bg-app-input focus-visible:outline-2 focus-visible:outline-app-accent aria-selected:bg-app-accent-bg aria-selected:text-app-accent`}
            onClick={(event) => {
              setSelection(jobId)
              event.currentTarget.focus()
            }}
            onDoubleClick={() => onConfirm(jobId)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (event.key === 'Enter' && jobId === selectedId) onConfirm(jobId)
                else setSelection(jobId)
                return
              }
              const options = event.currentTarget.parentElement?.children
              const targetIndex = {
                ArrowUp: index - 1,
                ArrowDown: index + 1,
                Home: 0,
                End: rows.length - 1
              }[event.key]
              if (targetIndex === undefined) return
              event.preventDefault()
              const target = rows[targetIndex]
              if (target) {
                setSelection(target.representativeJobId)
                const option = options?.[targetIndex]
                if (option instanceof HTMLElement) option.focus()
              }
            }}
          >
            <span className="font-mono">{jobId}</span>
            <span>{representativeName}</span>
          </div>
        ))}
      </div>
      {!rows.length && (
        <p role={error ? 'alert' : 'status'} className="my-3 px-3 text-small text-app-muted">
          {error || (loading ? '직업 정보를 불러오는 중입니다.' : '검색 결과가 없습니다.')}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button className="action-secondary" type="button" onClick={onClose}>
          취소
        </button>
        <button
          className="action-primary"
          type="button"
          disabled={!selectedId}
          onClick={() => {
            if (selectedId) onConfirm(selectedId)
          }}
        >
          확인
        </button>
      </div>
    </dialog>
  )
}
