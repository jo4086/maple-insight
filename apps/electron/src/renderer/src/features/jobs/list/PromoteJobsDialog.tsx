import { useEffect, useId, useRef, useState } from 'react'

import {
  promotionStages,
  validatePromotion,
  type PromotedClass,
  type PromoteJobsRequest,
  type PromotionError
} from '../../../../../shared/job-catalog'
import type { JobSummary } from '../../../../../shared/job-data'
import { affiliations, classGroups } from '../job-model'

const messages: Record<PromotionError, string> = {
  'invalid-request': '올리기 입력을 확인하세요.',
  'missing-display-name': '직업명을 입력하세요.',
  'missing-stage-4': '4차 jobID가 필요합니다.',
  'duplicate-stage': '같은 차수를 여러 번 선택할 수 없습니다.',
  'invalid-stage': '모든 jobID에 허용된 차수를 선택하세요.',
  'invalid-job-id': 'jobID는 숫자 1~5자리여야 합니다.',
  'duplicate-job-id': '같은 jobID를 여러 번 선택할 수 없습니다.',
  'already-promoted': '이미 올린 직업에 연결된 jobID가 있습니다.'
}

type Props = {
  jobs: JobSummary[]
  promotedClasses: PromotedClass[]
  saving: boolean
  error: string
  onClose: () => void
  onPromote: (request: PromoteJobsRequest) => Promise<boolean>
}

const fieldClass =
  'w-full rounded border border-app-border bg-app-surface px-2 py-1.5 text-app-text'

export function PromoteJobsDialog({
  jobs,
  promotedClasses,
  saving,
  error,
  onClose,
  onPromote
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorsId = useId()
  const [displayName, setDisplayName] = useState('')
  const [affiliation, setAffiliation] = useState('')
  const [classGroup, setClassGroup] = useState('')
  const [stages, setStages] = useState<Record<string, string>>({})
  const request = {
    displayName,
    affiliation,
    classGroup,
    stages: jobs.map(({ jobId }) => ({ jobId, stage: Number(stages[jobId] || NaN) }))
  }
  const errors = validatePromotion(request, promotedClasses)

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

  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={errorsId}
      className="m-auto max-h-[85vh] w-[min(94vw,36rem)] overflow-y-auto rounded-lg border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 className="section-title mb-4" id={titleId}>
        새 정식 직업
      </h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          if (!saving && !errors.length && (await onPromote(request)) && dialog.current) onClose()
        }}
      >
        <div className="grid gap-3 text-small sm:grid-cols-3">
          <label>
            직업명
            <input
              ref={nameInput}
              className={fieldClass}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
          {[
            { label: '소속군', options: affiliations, value: affiliation, set: setAffiliation },
            { label: '직군', options: classGroups, value: classGroup, set: setClassGroup }
          ].map(({ label, options, value, set }) => (
            <label key={label}>
              {label}
              <select
                aria-label={label}
                className={fieldClass}
                value={value}
                onChange={(event) => set(event.target.value)}
              >
                <option value="">선택 안 함</option>
                {options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <table className="mt-4 w-full table-fixed text-left text-small">
          <thead className="text-app-muted">
            <tr>
              <th className="w-20 py-2" scope="col">
                jobID
              </th>
              <th scope="col">jobName</th>
              <th className="w-24" scope="col">
                차수
              </th>
            </tr>
          </thead>
          <tbody>
            {jobs.map(({ jobId, jobName }) => (
              <tr className="border-t border-app-border" key={jobId}>
                <td className="py-2 font-mono">{jobId}</td>
                <td className="truncate pr-2" title={jobName}>
                  {jobName}
                </td>
                <td className="py-1">
                  <select
                    aria-label={`${jobId} 차수`}
                    className={fieldClass}
                    value={stages[jobId] ?? ''}
                    onChange={(event) => setStages({ ...stages, [jobId]: event.target.value })}
                  >
                    <option value="">선택</option>
                    {promotionStages.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}차
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul aria-live="polite" className="mt-3 text-small text-app-danger" id={errorsId}>
          {errors.map((code) => (
            <li key={code}>{messages[code]}</li>
          ))}
          {error && <li>{error}</li>}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <button className="action-secondary" type="button" onClick={onClose}>
            취소
          </button>
          <button className="action-primary" type="submit" disabled={saving || errors.length > 0}>
            올리기
          </button>
        </div>
      </form>
    </dialog>
  )
}
