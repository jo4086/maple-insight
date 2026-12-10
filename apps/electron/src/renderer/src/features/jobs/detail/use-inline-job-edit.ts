import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

import type { JobDataSnapshot, JobDraft, JobSummary } from '../../../../../shared/job-data'
import { getErrorMessage } from '../../../shared/lib/error-message'
import {
  emptyJobDraft,
  isStaleJobDraftError,
  jobDraftChanged,
  jobDraftForSave,
  shouldConfirmInlineNavigation
} from '../job-model'
import { useNavigationWarning } from '../use-navigation-warning'

function savedDraft(snapshot: JobDataSnapshot, job: JobSummary): JobDraft {
  const sourceJob = snapshot.jobs.find((candidate) => candidate.jobId === job.jobId) ?? job
  const group = snapshot.jobGroups.find(
    ({ representativeJobId }) => representativeJobId === job.jobId
  )
  const draft =
    snapshot.drafts.find((draft) => draft.jobId === job.jobId) ??
    emptyJobDraft(sourceJob, group?.classKey)
  return {
    ...draft,
    race: draft.race ?? '',
    affiliation: draft.affiliation || (group?.source === 'catalog' ? group.affiliation : ''),
    classGroup: draft.classGroup || (group?.source === 'catalog' ? group.classGroup : '')
  }
}

export function useInlineJobEdit(
  version: string,
  selectedId: string,
  selectedJob: JobSummary | null,
  snapshot: JobDataSnapshot | null,
  setSnapshot: Dispatch<SetStateAction<JobDataSnapshot | null>>
) {
  const [editing, setEditing] = useState<JobDraft | null>(null)
  const [editBaseline, setEditBaseline] = useState<JobDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [staleConflict, setStaleConflict] = useState(false)
  const [error, setError] = useState('')
  const inlineOperationGeneration = useRef(0)
  const activeInlineOperation = useRef<number | null>(null)
  const inlineContext = useRef({ version, selectedId })
  if (inlineContext.current.version !== version) {
    inlineOperationGeneration.current += 1
    inlineContext.current = { version, selectedId }
  }
  const hasInlineChanges = Boolean(
    editing && editBaseline && jobDraftChanged(editBaseline, editing)
  )
  const blocksInlineNavigation = shouldConfirmInlineNavigation(hasInlineChanges, saving)
  const warning = blocksInlineNavigation
    ? saving
      ? '작업본을 저장하고 있습니다. 이동하면 저장 결과를 확인할 수 없습니다.'
      : '저장하지 않은 변경사항이 있습니다. 변경사항을 버리고 이동할까요?'
    : ''
  useNavigationWarning(warning)

  const clearEdit = (): void => {
    setEditing(null)
    setEditBaseline(null)
    setStaleConflict(false)
    setError('')
  }

  const changeContext = (jobId: string): void => {
    if (inlineContext.current.selectedId === jobId) return
    inlineOperationGeneration.current += 1
    inlineContext.current = { version, selectedId: jobId }
    setSaving(false)
    clearEdit()
  }

  useEffect(() => {
    inlineOperationGeneration.current += 1
    inlineContext.current = { version, selectedId: '' }
    setSaving(false)
    clearEdit()
  }, [version])

  const currentDraft =
    editing ?? (snapshot && selectedJob ? savedDraft(snapshot, selectedJob) : null)

  const beginInlineEdit = (): void => {
    if (!snapshot?.editorAvailable || !selectedJob) return
    const current = savedDraft(snapshot, selectedJob)
    setEditBaseline(current)
    setEditing({ ...current })
    setStaleConflict(false)
  }

  type InlineOperation = { generation: number; version: string; jobId: string }

  const beginInlineOperation = (jobId: string): InlineOperation => {
    const generation = inlineOperationGeneration.current + 1
    inlineOperationGeneration.current = generation
    activeInlineOperation.current = generation
    setSaving(true)
    return { generation, version, jobId }
  }

  const isCurrentInlineOperation = (operation: InlineOperation): boolean =>
    inlineOperationGeneration.current === operation.generation &&
    inlineContext.current.version === operation.version &&
    inlineContext.current.selectedId === operation.jobId

  const finishInlineOperation = (operation: InlineOperation): void => {
    if (activeInlineOperation.current !== operation.generation) return
    activeInlineOperation.current = null
    setSaving(false)
  }

  const commitInlineSave = async (
    candidate: JobDraft,
    expectedChangeSetId: string,
    operation: InlineOperation
  ): Promise<void> => {
    const saved = await window.api.saveJobDraft({
      version: operation.version,
      expectedChangeSetId,
      draft: jobDraftForSave(candidate)
    })
    if (!isCurrentInlineOperation(operation)) return
    setSnapshot((current) =>
      current
        ? {
            ...current,
            drafts: [...current.drafts.filter((draft) => draft.jobId !== saved.jobId), saved]
          }
        : current
    )
    setEditing(null)
    setEditBaseline(null)
    setStaleConflict(false)
  }

  const saveInline = async (): Promise<void> => {
    if (!editing || !snapshot?.changeSetId || staleConflict) return
    const operation = beginInlineOperation(editing.jobId)
    setError('')
    try {
      await commitInlineSave(editing, snapshot.changeSetId, operation)
    } catch (caught) {
      if (!isCurrentInlineOperation(operation)) return
      setStaleConflict(isStaleJobDraftError(caught))
      setError(
        isStaleJobDraftError(caught)
          ? '다른 변경으로 작업본 기준이 바뀌었습니다. 현재 입력은 유지됩니다.'
          : getErrorMessage(caught)
      )
    } finally {
      finishInlineOperation(operation)
    }
  }

  const reloadInlineLatest = async (): Promise<void> => {
    if (!version || !selectedJob || !window.confirm('현재 입력을 버리고 최신 작업본을 불러올까요?'))
      return
    const operation = beginInlineOperation(selectedJob.jobId)
    try {
      const next = await window.api.listJobData(operation.version)
      if (!isCurrentInlineOperation(operation)) return
      setSnapshot(next)
      setEditing(null)
      setEditBaseline(null)
      setStaleConflict(false)
      setError('')
    } catch (caught) {
      if (isCurrentInlineOperation(operation)) setError(getErrorMessage(caught))
    } finally {
      finishInlineOperation(operation)
    }
  }

  const retryInlineLatest = async (): Promise<void> => {
    if (!version || !editing) return
    const operation = beginInlineOperation(editing.jobId)
    try {
      const next = await window.api.listJobData(operation.version)
      if (!isCurrentInlineOperation(operation)) return
      const latest = next.drafts.find(({ jobId }) => jobId === operation.jobId)
      const databaseJob = next.jobs.find(({ jobId }) => jobId === operation.jobId)
      if (!next.editorAvailable || !next.changeSetId)
        throw new Error('현재 버전의 편집 작업본을 사용할 수 없습니다.')
      if (!latest && !databaseJob) throw new Error('DB 직업 데이터를 찾을 수 없습니다.')
      const candidate = jobDraftForSave(
        {
          ...editing,
          jobName: latest?.jobName ?? databaseJob!.jobName
        },
        latest?.revision ?? 0
      )
      setSnapshot(next)
      setEditing(candidate)
      await commitInlineSave(candidate, next.changeSetId, operation)
      if (isCurrentInlineOperation(operation)) setError('')
    } catch (caught) {
      if (!isCurrentInlineOperation(operation)) return
      setStaleConflict(isStaleJobDraftError(caught))
      setError(getErrorMessage(caught))
    } finally {
      finishInlineOperation(operation)
    }
  }

  const confirmInlineNavigation = (): boolean => !blocksInlineNavigation || window.confirm(warning)

  return {
    editing,
    setEditing,
    saving,
    staleConflict,
    error,
    hasInlineChanges,
    currentDraft,
    beginInlineEdit,
    clearEdit,
    changeContext,
    confirmInlineNavigation,
    saveInline,
    reloadInlineLatest,
    retryInlineLatest
  }
}
