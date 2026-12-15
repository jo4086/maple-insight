import type { JobGroup } from '../../../../../shared/job-data'

export function filterLoadableJobs<
  T extends Pick<JobGroup, 'representativeJobId' | 'representativeName'>
>(jobs: T[], query: string): T[] {
  const term = query.trim().toLocaleLowerCase()
  return jobs.filter(
    ({ representativeJobId, representativeName }) =>
      representativeJobId.toLocaleLowerCase().includes(term) ||
      representativeName.toLocaleLowerCase().includes(term)
  )
}
