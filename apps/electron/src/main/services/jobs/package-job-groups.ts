import {
  affiliations,
  allClassKeyMap,
  classJobIdMap,
  classTree,
  classifyJobId,
  type ClassGroup,
  type ClassTreeNode
} from '@maple/data-core'

import type { JobGroup, JobSummary } from '../../../shared/job-data'

export function packageJobs(): JobSummary[] {
  return [
    ...new Map(
      Object.values(classJobIdMap).flatMap((stages) =>
        Object.values(stages).flatMap((stage) => Object.entries(stage))
      )
    )
  ].flatMap(([jobId, jobName]) => (typeof jobName === 'string' ? [{ jobId, jobName }] : []))
}

function canonicalTaxonomyJobs(jobs: JobSummary[]): JobSummary[] {
  const canonicalByNormalizedId = new Map<string, JobSummary>()
  for (const job of jobs) {
    const classification = classifyJobId(job.jobId)
    if (!('normalizedJobId' in classification)) continue
    const current = canonicalByNormalizedId.get(classification.normalizedJobId)
    if (
      current === undefined ||
      job.jobId.length < current.jobId.length ||
      (job.jobId.length === current.jobId.length && job.jobId.localeCompare(current.jobId) < 0)
    )
      canonicalByNormalizedId.set(classification.normalizedJobId, job)
  }
  return [...canonicalByNormalizedId.values()]
}

const DISPLAY_CLASS_GROUPS = [
  '전사',
  '마법사',
  '궁수',
  '도적',
  '해적'
] as const satisfies readonly ClassGroup[]

type JobDisplayOrder = {
  affiliation: number
  classGroup: number
}

const jobDisplayOrder = new Map<string, JobDisplayOrder>()

for (const { affiliation, roots } of classTree) {
  const visit = (
    node: ClassTreeNode,
    inheritedClassGroup?: ClassGroup | readonly ClassGroup[]
  ): void => {
    const classGroup = node.classGroup ?? inheritedClassGroup
    const classGroups = classGroup === undefined ? [] : [classGroup].flat()
    jobDisplayOrder.set(allClassKeyMap[node.className], {
      affiliation: affiliations.indexOf(affiliation),
      classGroup: Math.min(
        ...classGroups.map((value) => DISPLAY_CLASS_GROUPS.indexOf(value)),
        DISPLAY_CLASS_GROUPS.length
      )
    })
    node.children?.forEach((child) => visit(child, classGroup))
  }
  roots.forEach((root) => visit(root))
}

function compareJobGroups(left: JobGroup, right: JobGroup): number {
  const leftOrder = jobDisplayOrder.get(left.classKey)
  const rightOrder = jobDisplayOrder.get(right.classKey)
  return (
    (leftOrder?.affiliation ?? affiliations.length) -
      (rightOrder?.affiliation ?? affiliations.length) ||
    (leftOrder?.classGroup ?? DISPLAY_CLASS_GROUPS.length) -
      (rightOrder?.classGroup ?? DISPLAY_CLASS_GROUPS.length) ||
    Number(left.representativeJobId) - Number(right.representativeJobId) ||
    left.representativeJobId.localeCompare(right.representativeJobId) ||
    left.classKey.localeCompare(right.classKey)
  )
}

export function groupPackageJobs(jobs: JobSummary[]): JobGroup[] {
  const classified = canonicalTaxonomyJobs(jobs).map((job) => ({
    job,
    classification: classifyJobId(job.jobId)
  }))
  const groups: JobGroup[] = []

  for (const { job: representative, classification } of classified) {
    if (classification.kind !== 'job') continue
    for (const finalMatch of classification.matches.filter(({ stage }) => stage === 4)) {
      const advancements = classified.flatMap(({ job, classification: candidate }) => {
        if (candidate.kind !== 'job') return []
        return candidate.matches
          .filter(({ classKey }) => classKey === finalMatch.classKey)
          .map((match) => ({
            jobId: job.jobId,
            jobName: job.jobName,
            displayName: match.className,
            stage: match.stage,
            requiresReview: candidate.ambiguous
          }))
      })
      advancements.sort(
        (left, right) => left.stage - right.stage || left.jobId.localeCompare(right.jobId)
      )
      groups.push({
        source: 'taxonomy',
        classKey: finalMatch.classKey,
        representativeJobId: representative.jobId,
        representativeName: finalMatch.className,
        advancements
      })
    }
  }

  return groups.sort(compareJobGroups)
}
