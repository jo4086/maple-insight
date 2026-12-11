import { describe, expect, it } from 'vitest'

import type { PromotedClass } from '../../../shared/job-catalog'
import type { JobGroup } from '../../../shared/job-data'

import { mergePromotedJobGroups } from './promoted-job-groups'

const hero: JobGroup = {
  source: 'taxonomy',
  classKey: 'hero',
  representativeJobId: '112',
  representativeName: '히어로',
  advancements: [{ jobId: '100', jobName: '검사', stage: 1, requiresReview: false }]
}

const promoted: PromotedClass = {
  classKey: 'app-00000000-0000-4000-8000-000000000000',
  createdAt: '2026-12-10T00:00:00.000Z',
  displayName: '레테',
  affiliation: '노바',
  race: 'nova',
  classGroup: ['전사'],
  stages: [
    { jobId: '19112', stage: 4 },
    { jobId: '19100', stage: 1 },
    { jobId: '19000', stage: 0 }
  ]
}
const final = { jobId: '19112', jobName: '원본 4차' }
const base = { jobId: '19000', jobName: '원본 0차' }

describe('mergePromotedJobGroups', () => {
  it('appends the catalog group in stage order and omits stages absent from the version', () => {
    expect(mergePromotedJobGroups([final, base], [hero], [promoted])).toEqual([
      hero,
      {
        source: 'catalog',
        classKey: promoted.classKey,
        representativeJobId: final.jobId,
        representativeName: '레테',
        affiliation: '노바',
        race: 'nova',
        classGroup: ['전사'],
        advancements: [
          { ...base, stage: 0, requiresReview: false },
          { ...final, stage: 4, requiresReview: false }
        ]
      }
    ])
  })

  it('omits the whole group when its representative is absent', () => {
    expect(mergePromotedJobGroups([base], [hero], [promoted])).toEqual([hero])
  })

  it.each(['112', '100'])('omits a group overlapping taxonomy jobID %s', (jobId) => {
    const overlapping = { ...promoted, stages: [...promoted.stages, { jobId, stage: 6 }] }
    expect(mergePromotedJobGroups([final, base], [hero], [overlapping])).toEqual([hero])
  })
})
