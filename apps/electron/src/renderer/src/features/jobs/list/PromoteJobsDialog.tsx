import { useEffect, useId, useRef, useState } from 'react'

import {
  promotionStages,
  validateAttachment,
  validatePromotion,
  type AttachmentError,
  type AttachJobsRequest,
  type PromotedClass,
  type PromoteJobsRequest,
  type PromotionError
} from '../../../../../shared/job-catalog'
import type { JobSummary } from '../../../../../shared/job-data'
import { ClassGroupPicker } from '../ClassGroupPicker'
import { occupiedAttachmentStages } from '../job-model'

import { JobTaxonomySelect, type JobTaxonomyCatalog } from './JobTaxonomySelect'

const messages: Record<PromotionError | AttachmentError, string> = {
  'invalid-request': '올리기 입력을 확인하세요.',
  'missing-display-name': '직업명을 입력하세요.',
  'missing-stage-4': '4차 jobID가 필요합니다.',
  'duplicate-stage': '같은 차수를 여러 번 선택할 수 없습니다.',
  'invalid-stage': '모든 jobID에 허용된 차수를 선택하세요.',
  'invalid-job-id': 'jobID는 숫자 1~5자리여야 합니다.',
  'duplicate-job-id': '같은 jobID를 여러 번 선택할 수 없습니다.',
  'unknown-class': '기존 직업을 선택하세요.',
  'stage-taken': '기존 직업에 이미 연결된 차수가 있습니다.',
  'already-promoted': '이미 올린 직업에 연결된 jobID가 있습니다.'
}

type Props = {
  jobs: JobSummary[]
  availableJobs?: JobSummary[]
  startWithAttachment?: boolean
  taxonomy: JobTaxonomyCatalog
  promotedClasses: PromotedClass[]
  databaseClasses: (Pick<PromotedClass, 'classKey' | 'displayName' | 'stages'> & {
    appClass?: boolean
  })[]
  saving: boolean
  error: string
  onClose: () => void
  onPromote: (request: PromoteJobsRequest | AttachJobsRequest) => Promise<boolean>
}

const fieldClass =
  'w-full rounded border border-app-border bg-app-surface px-2 py-1.5 text-app-text'

export function PromoteJobsDialog({
  jobs,
  availableJobs = [],
  startWithAttachment = false,
  taxonomy,
  promotedClasses,
  databaseClasses,
  saving,
  error,
  onClose,
  onPromote
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorsId = useId()
  const [attaching, setAttaching] = useState(startWithAttachment)
  const [extraJobs, setExtraJobs] = useState<JobSummary[]>([])
  const [classKey, setClassKey] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [affiliation, setAffiliation] = useState('')
  const [race, setRace] = useState('')
  const [classGroup, setClassGroup] = useState<string[]>([])
  const [stages, setStages] = useState<Record<string, string>>({})
  const promotion = {
    displayName,
    affiliation,
    race,
    classGroup,
    stages: jobs.map(({ jobId }) => ({ jobId, stage: Number(stages[jobId] || NaN) }))
  }
  const attachmentJobs = [...jobs, ...extraJobs]
  const attachment = {
    classKey,
    stages: attachmentJobs.map(({ jobId }) => ({ jobId, stage: Number(stages[jobId] || NaN) }))
  }
  const targets = [...promotedClasses, ...databaseClasses]
  const target = databaseClasses.find((item) => item.classKey === classKey)
  const exclusive =
    target && !target.appClass
      ? [...promotedClasses, ...databaseClasses.filter(({ appClass }) => appClass)]
      : targets
  const errors = attaching
    ? validateAttachment(attachment, targets, exclusive)
    : validatePromotion(promotion, targets)
  const occupiedStages = occupiedAttachmentStages(attaching ? classKey : '', targets)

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
        {attaching ? '기존 직업에 추가' : '새 정식 직업'}
      </h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          if (
            !saving &&
            !errors.length &&
            (await onPromote(attaching ? attachment : promotion)) &&
            dialog.current
          )
            onClose()
        }}
      >
        {targets.length > 0 && !startWithAttachment && (
          <div className="mb-4 flex gap-2" role="group" aria-label="올리기 방식">
            <button
              type="button"
              className={attaching ? 'action-secondary' : 'action-primary'}
              aria-pressed={!attaching}
              disabled={saving}
              onClick={() => setAttaching(false)}
            >
              새 정식 직업
            </button>
            <button
              type="button"
              className={attaching ? 'action-primary' : 'action-secondary'}
              aria-pressed={attaching}
              disabled={saving}
              onClick={() => setAttaching(true)}
            >
              기존 직업에 추가
            </button>
          </div>
        )}
        {attaching ? (
          <label className="block text-small">
            기존 직업
            <select
              aria-label="기존 직업"
              className={fieldClass}
              value={classKey}
              disabled={saving}
              onChange={(event) => setClassKey(event.target.value)}
            >
              <option value="">선택</option>
              {targets.map((item) => (
                <option key={item.classKey} value={item.classKey}>
                  {item.displayName} ({item.stages.find(({ stage }) => stage === 4)?.jobId})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="grid gap-3 text-small grid-cols-4">
            <label>
              직업명
              <input
                ref={nameInput}
                className={fieldClass}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <label>
              소속군
              <JobTaxonomySelect
                field="affiliation"
                label="소속군"
                taxonomy={taxonomy}
                className="w-full"
                value={affiliation}
                disabled={saving}
                onChange={setAffiliation}
              />
            </label>
            <label>
              종족
              <JobTaxonomySelect
                field="race"
                taxonomy={taxonomy}
                className="w-full"
                value={race}
                disabled={saving}
                onChange={setRace}
              />
            </label>
            <div className="col-span-4">
              직업군
              <ClassGroupPicker value={classGroup} onChange={setClassGroup} disabled={saving} />
            </div>
          </div>
        )}
        {attaching && availableJobs.length > 0 && (
          <label className="mt-3 block text-small">
            편입할 직업 추가
            <select
              className={fieldClass}
              value=""
              disabled={saving}
              onChange={({ target }) => {
                const job = availableJobs.find(({ jobId }) => jobId === target.value)
                if (job) setExtraJobs((current) => [...current, job])
              }}
            >
              <option value="">jobID 선택</option>
              {availableJobs
                .filter(({ jobId }) => !attachmentJobs.some((job) => job.jobId === jobId))
                .map(({ jobId, jobName }) => (
                  <option key={jobId} value={jobId}>
                    {jobId} · {jobName}
                  </option>
                ))}
            </select>
          </label>
        )}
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
            {(attaching ? attachmentJobs : jobs).map(({ jobId, jobName }) => (
              <tr className="border-t border-app-border" key={jobId}>
                <td className="py-2 font-mono">{jobId}</td>
                <td className="truncate pr-2">
                  {jobName}
                  {attaching && extraJobs.some((job) => job.jobId === jobId) && (
                    <button
                      type="button"
                      className="ml-2 text-app-muted"
                      onClick={() =>
                        setExtraJobs((current) => current.filter((job) => job.jobId !== jobId))
                      }
                      aria-label={`${jobId} 제외`}
                    >
                      제외
                    </button>
                  )}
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
                      <option key={stage} value={stage} disabled={occupiedStages.has(stage)}>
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
            {attaching ? '추가' : '올리기'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
