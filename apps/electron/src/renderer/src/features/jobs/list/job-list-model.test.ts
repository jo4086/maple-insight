import { describe, expect, it } from 'vitest'

import type { JobGroup } from '../../../../../shared/job-data'
import { emptyJobDraft } from '../job-model'

import {
  buildClassJobRows,
  buildUnclassifiedJobRows,
  toggleSelection,
  toggleVisibleSelection,
  visibleSelection,
  visibleUnclassifiedRows
} from './job-list-model'

describe('job list rows', () => {
  it('uses the representative name, linked IDs, and draft metadata', () => {
    const group: JobGroup = {
      classKey: 'hero',
      representativeJobId: '112',
      representativeName: '히어로',
      advancements: [
        { jobId: '000', jobName: '초보자', stage: 0, requiresReview: false },
        { jobId: '112', jobName: '검성', stage: 4, requiresReview: false }
      ]
    }
    const draft = { ...emptyJobDraft(group.advancements[1]), affiliation: '모험가', classGroup: '' }
    expect(buildClassJobRows([group], [draft])).toEqual([
      {
        jobId: '112',
        jobName: '히어로',
        affiliation: '모험가',
        classGroup: '—',
        linkedJobIds: ['000', '112']
      }
    ])
    expect(buildClassJobRows([group], [])[0].affiliation).toBe('—')
  })

  it('marks hidden rows and filters them only when requested', () => {
    const rows = buildUnclassifiedJobRows(
      [
        { jobId: '01', jobName: 'A' },
        { jobId: '02', jobName: 'B' }
      ],
      ['02', '03']
    )
    expect(visibleUnclassifiedRows(rows, true).map(({ hidden }) => hidden)).toEqual([false, true])
    expect(visibleUnclassifiedRows(rows, false).map(({ jobId }) => jobId)).toEqual(['01'])
  })

  it('sorts unclassified rows by numeric jobID', () => {
    const rows = buildUnclassifiedJobRows(
      ['1000', '200', '100', '9', '000'].map((jobId) => ({ jobId, jobName: jobId })),
      []
    )
    expect(rows.map(({ jobId }) => jobId)).toEqual(['000', '9', '100', '200', '1000'])
  })
})

describe('table selection', () => {
  it('toggles rows and selects/deselects only the current visible IDs', () => {
    const selected = toggleSelection(new Set(['elsewhere']), 'a')
    expect(visibleSelection(selected, ['a', 'b'])).toEqual({
      selectedIds: ['a'],
      all: false,
      indeterminate: true
    })
    const all = toggleVisibleSelection(selected, ['a', 'b'])
    expect(visibleSelection(all, ['a', 'b'])).toEqual({
      selectedIds: ['a', 'b'],
      all: true,
      indeterminate: false
    })
    expect(toggleVisibleSelection(all, ['a', 'b'])).toEqual(new Set(['elsewhere']))
    expect(toggleSelection(selected, 'a')).toEqual(new Set(['elsewhere']))
    expect(visibleSelection(all, [])).toEqual({ selectedIds: [], all: false, indeterminate: false })
  })
})
