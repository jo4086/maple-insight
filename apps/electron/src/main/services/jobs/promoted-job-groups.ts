import { isPromotionStage, type PromotedClass } from '../../../shared/job-catalog'
import type { JobAdvancement, JobGroup, JobSummary } from '../../../shared/job-data'

export function groupedJobIds(groups: readonly JobGroup[]): Set<string> {
  return new Set(
    groups.flatMap((group) => [
      group.representativeJobId,
      ...group.advancements.map(({ jobId }) => jobId)
    ])
  )
}

export function mergePromotedJobGroups(
  jobs: readonly JobSummary[],
  taxonomyGroups: readonly JobGroup[],
  promotedClasses: readonly PromotedClass[]
): JobGroup[] {
  const jobsById = new Map(jobs.map((job) => [job.jobId, job]))
  const taxonomyIds = groupedJobIds(taxonomyGroups)
  const groups = [...taxonomyGroups]
  for (const item of promotedClasses) {
    const representative = item.stages.find(({ stage }) => stage === 4)
    if (
      !representative ||
      !jobsById.has(representative.jobId) ||
      item.stages.some(({ jobId }) => taxonomyIds.has(jobId))
    )
      continue

    const advancements = item.stages.flatMap(({ jobId, stage }): JobAdvancement[] => {
      const job = jobsById.get(jobId)
      if (!job || !isPromotionStage(stage)) return []
      return [{ ...job, stage, requiresReview: false }]
    })
    groups.push({
      source: 'catalog',
      classKey: item.classKey,
      representativeJobId: representative.jobId,
      representativeName: item.displayName,
      affiliation: item.affiliation,
      race: item.race,
      classGroup: item.classGroup,
      advancements: advancements.sort((a, b) => a.stage - b.stage)
    })
  }
  return groups
}
