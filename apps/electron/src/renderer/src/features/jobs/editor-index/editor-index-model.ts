import { compareJobIds } from '../../../../../shared/job-catalog'
import type { JobDataSnapshot } from '../../../../../shared/job-data'
import { buildClassJobRows } from '../list/job-list-model'

export function editorEntries(snapshot: JobDataSnapshot) {
  const formal = buildClassJobRows(snapshot.jobGroups, snapshot.drafts, snapshot.weaponTypes)
  const classKeys = new Map(
    snapshot.jobGroups.map((group) => [group.representativeJobId, group.classKey])
  )
  const linkedIds = new Set(formal.flatMap(({ linkedJobIds }) => linkedJobIds))
  const jobs = new Map(snapshot.jobs.map((job) => [job.jobId, job]))
  const fallback = new Map(
    snapshot.jobs
      .filter(({ jobId }) => !classKeys.has(jobId) && !linkedIds.has(jobId))
      .map((job) => [job.jobId, job])
  )
  const labels = new Map([...classKeys].map(([id, key]) => [id, [key]]))

  const promotedIds = new Set(
    formal.filter(({ source }) => source === 'catalog').flatMap(({ linkedJobIds }) => linkedJobIds)
  )

  for (const draft of snapshot.drafts) {
    // Existing drafts for linked IDs remain accessible in the editor index.
    if (!classKeys.has(draft.jobId) && !promotedIds.has(draft.jobId)) {
      fallback.set(
        draft.jobId,
        jobs.get(draft.jobId) ?? {
          jobId: draft.jobId,
          jobName: draft.jobName
        }
      )
    }
    if (draft.englishName) {
      labels.set(draft.jobId, [
        ...(labels.get(draft.jobId) ?? []),
        `${draft.englishName} · revision ${draft.revision}`
      ])
    }
  }

  return {
    formal,
    fallback: [...fallback.values()].sort((a, b) => compareJobIds(a.jobId, b.jobId)),
    classKeys,
    labels,
    linkedIds
  }
}
