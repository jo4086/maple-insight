import { describe, expect, it } from 'vitest'

import type { JobDataSnapshot, JobSummary } from '../../../../../shared/job-data'
import { emptyJobDraft } from '../job-model'

import { editorEntries } from './editor-index-model'

const representative = { jobId: '112', jobName: '검성' }
const linked = { jobId: '110', jobName: '파이터' }
const unlinked = { jobId: '20', jobName: '기존 직업' }
const unknown = { jobId: '1000', jobName: '복구 초안' }

const snapshot: JobDataSnapshot = {
  jobs: [representative, linked, unlinked],
  jobGroups: [
    {
      source: 'taxonomy',
      classKey: 'hero',
      representativeJobId: representative.jobId,
      representativeName: '히어로',
      advancements: [
        { ...linked, stage: 2, requiresReview: false },
        { ...representative, stage: 4, requiresReview: false }
      ]
    }
  ],
  drafts: [],
  weaponTypes: [],
  changeSetId: null,
  editorAvailable: true
}

function draft(job: JobSummary, englishName: string, revision: number) {
  return { ...emptyJobDraft(job), englishName, revision }
}

describe('editorEntries', () => {
  it('builds formal rows from representative groups and retains their linked IDs', () => {
    const { formal } = editorEntries(snapshot)
    expect(formal).toEqual([
      {
        jobId: '112',
        source: 'taxonomy',
        classKey: 'hero',
        mainStat: 'STR',
        subStat: 'DEX',
        primaryWeapon: '—',
        jobName: '히어로',
        affiliation: '모험가',
        classGroup: '전사',
        linkedJobIds: ['110', '112']
      }
    ])
  })

  it('excludes representative and linked source jobs from fallback', () => {
    expect(editorEntries(snapshot).fallback).toEqual([unlinked])
  })

  it('keeps unknown and unlinked drafts accessible and uses the source name when available', () => {
    const { fallback } = editorEntries({
      ...snapshot,
      drafts: [
        draft({ ...unlinked, jobName: '예전 이름' }, 'Existing Job', 2),
        draft(unknown, 'Recovered Job', 1)
      ]
    })
    expect(fallback).toEqual([unlinked, unknown])
  })

  it('keeps an existing linked draft accessible without duplicating a representative draft', () => {
    const { fallback } = editorEntries({
      ...snapshot,
      drafts: [draft(linked, 'Fighter', 1), draft(representative, 'Hero', 2)]
    })
    expect(fallback).toEqual([unlinked, linked])
  })

  it('removes promoted linked drafts from fallback until their class is demoted', () => {
    const group = {
      ...snapshot.jobGroups[0],
      source: 'catalog' as const,
      affiliation: '노바',
      classGroup: ['전사']
    }
    const promoted = { ...snapshot, jobGroups: [group], drafts: [draft(linked, 'Fighter', 1)] }
    expect(editorEntries(promoted).fallback).toEqual([unlinked])
    expect(editorEntries({ ...promoted, jobGroups: [] }).fallback).toEqual([
      unlinked,
      linked,
      representative
    ])
  })

  it('attaches English draft names and revisions to both kinds of rows', () => {
    const { labels } = editorEntries({
      ...snapshot,
      drafts: [draft(representative, 'Recovered Hero', 1), draft(unknown, 'Recovered Job', 3)]
    })
    expect(labels.get('112')).toEqual(['hero', 'Recovered Hero · revision 1'])
    expect(labels.get('1000')).toEqual(['Recovered Job · revision 3'])
  })

  it('sorts fallback by jobID numerically, even when ID lengths differ', () => {
    const { fallback } = editorEntries({
      ...snapshot,
      jobs: [unlinked, { jobId: '9', jobName: 'Nine' }, { jobId: '100', jobName: 'Hundred' }]
    })
    expect(fallback.map(({ jobId }) => jobId)).toEqual(['9', '20', '100'])
  })
})
