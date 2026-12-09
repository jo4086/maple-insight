import { compareJobIds } from '../../../../../shared/job-catalog'
import type { JobDraft, JobGroup, JobSummary } from '../../../../../shared/job-data'

export function buildClassJobRows(groups: JobGroup[], drafts: JobDraft[]) {
  const byId = new Map(drafts.map((draft) => [draft.jobId, draft]))
  return groups.map((group) => {
    const draft = byId.get(group.representativeJobId)
    return {
      jobId: group.representativeJobId,
      jobName: group.representativeName,
      affiliation: draft?.affiliation.trim() || '—',
      classGroup: draft?.classGroup.trim() || '—',
      linkedJobIds: [...new Set(group.advancements.map(({ jobId }) => jobId))]
    }
  })
}

export function buildUnclassifiedJobRows(jobs: JobSummary[], hiddenIds: readonly string[]) {
  const hidden = new Set(hiddenIds)
  return [...jobs]
    .sort((a, b) => compareJobIds(a.jobId, b.jobId))
    .map((job) => ({ ...job, hidden: hidden.has(job.jobId) }))
}

export type ClassJobRow = ReturnType<typeof buildClassJobRows>[number]
export type UnclassifiedJobRow = ReturnType<typeof buildUnclassifiedJobRows>[number]

export function visibleUnclassifiedRows(rows: UnclassifiedJobRow[], showHidden: boolean) {
  return showHidden ? rows : rows.filter((row) => !row.hidden)
}

export function toggleSelection(selected: ReadonlySet<string>, jobId: string): Set<string> {
  const next = new Set(selected)
  if (next.has(jobId)) next.delete(jobId)
  else next.add(jobId)
  return next
}

export function visibleSelection(selected: ReadonlySet<string>, visibleIds: string[]) {
  const selectedIds = visibleIds.filter((id) => selected.has(id))
  return {
    selectedIds,
    all: visibleIds.length > 0 && selectedIds.length === visibleIds.length,
    indeterminate: selectedIds.length > 0 && selectedIds.length < visibleIds.length
  }
}

export function toggleVisibleSelection(
  selected: ReadonlySet<string>,
  visibleIds: string[]
): Set<string> {
  const next = new Set(selected)
  const { all } = visibleSelection(selected, visibleIds)
  for (const id of visibleIds) {
    if (all) next.delete(id)
    else next.add(id)
  }
  return next
}
