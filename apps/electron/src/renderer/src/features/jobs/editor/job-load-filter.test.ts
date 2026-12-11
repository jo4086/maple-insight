import { describe, expect, it } from 'vitest'

import { filterLoadableJobs } from './job-load-filter'

const jobs = [
  { representativeJobId: '112', representativeName: '히어로' },
  { representativeJobId: '5112', representativeName: 'Mikhail' },
  { representativeJobId: '3612', representativeName: '제논' }
]

describe('filterLoadableJobs', () => {
  it('matches an ID substring in snapshot order', () => {
    expect(filterLoadableJobs(jobs, '112')).toEqual(jobs.slice(0, 2))
  })

  it('matches a name substring case-insensitively', () => {
    expect(filterLoadableJobs(jobs, ' KHA ')).toEqual([jobs[1]])
    expect(filterLoadableJobs(jobs, '히어')).toEqual([jobs[0]])
  })

  it('handles blank and unmatched searches', () => {
    expect(filterLoadableJobs(jobs, ' ')).toEqual(jobs)
    expect(filterLoadableJobs(jobs, 'xyz')).toEqual([])
  })
})
