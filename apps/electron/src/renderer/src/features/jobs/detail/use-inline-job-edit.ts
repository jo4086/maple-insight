import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

import type { JobDataSnapshot, JobDraft, JobSummary } from '../../../../../shared/job-data'
import { getErrorMessage } from '../../../shared/lib/error-message'
import {
  draftForGroup,
  editableJobGroup,
  isStaleJobDraftError,
  jobDraftChanged,
  jobDraftForSave,
  rebaseJobDraft,
  shouldConfirmInlineNavigation
} from '../job-model'
import { useNavigationWarning } from '../use-navigation-warning'

function savedDraft(snapshot: JobDataSnapshot, job: JobSummary): JobDraft {
  const sourceJob = snapshot.jobs.find((candidate) => candidate.jobId === job.jobId) ?? job
  const group = snapshot.jobGroups.find(
    ({ representativeJobId }) => representativeJobId === job.jobId
  )
  return (
    snapshot.drafts.find((draft) => draft.jobId === job.jobId) ?? draftForGroup(sourceJob, group)
  )
}

export function useInlineJobEdit(
  version: string,
  selectedId: string,
  selectedJob: JobSummary | null,
  snapshot: JobDataSnapshot | null,
  setSnapshot: Dispatch<SetStateAction<JobDataSnapshot | null>>,
  onSaved: () => void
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
    if (!snapshot || !selectedJob || !editableJobGroup(snapshot, selectedJob.jobId)) return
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
    classKey: string,
    operation: InlineOperation
  ): Promise<void> => {
    const { classKey: _key, ...draft } = jobDraftForSave(candidate)
    const saved = await window.api.savePendingJobEdit({
      version: operation.version,
      classKey,
      draft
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
    onSaved()
  }

  const saveInline = async (): Promise<void> => {
    const group = editing && editableJobGroup(snapshot, editing.jobId)
    if (!editing || !group || staleConflict) return
    const operation = beginInlineOperation(editing.jobId)
    setError('')
    try {
      await commitInlineSave(editing, group.classKey, operation)
    } catch (caught) {
      if (!isCurrentInlineOperation(operation)) return
      setStaleConflict(isStaleJobDraftError(caught))
      setError(
        isStaleJobDraftError(caught)
          ? '편집을 시작한 뒤 DB revision이 바뀌었습니다. 현재 입력은 유지됩니다.'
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
      const group = editableJobGroup(next, selectedJob.jobId)
      setSnapshot({
        ...next,
        drafts: next.drafts.map((draft) =>
          draft.jobId === selectedJob.jobId && group
            ? { ...draft, revision: group.databaseRevision ?? 0 }
            : draft
        )
      })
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
    if (!version || !editing || !editBaseline) return
    const operation = beginInlineOperation(editing.jobId)
    try {
      const next = await window.api.listJobData(operation.version)
      if (!isCurrentInlineOperation(operation)) return
      const databaseJob = next.jobs.find(({ jobId }) => jobId === operation.jobId)
      const group = editableJobGroup(next, operation.jobId)
      if (!group || !databaseJob) throw new Error('편집할 대표 직업을 찾을 수 없습니다.')
      const latest = savedDraft(next, databaseJob)
      const candidate = jobDraftForSave(
        rebaseJobDraft(editBaseline, editing, latest),
        group.databaseRevision ?? 0
      )
      setSnapshot(next)
      setEditing(candidate)
      await commitInlineSave(candidate, group.classKey, operation)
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
