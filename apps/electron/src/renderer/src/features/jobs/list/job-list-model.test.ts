import { describe, expect, it } from 'vitest'

import type { JobGroup } from '../../../../../shared/job-data'
import { pendingWeaponOption } from '../../../../../shared/job-weapons'
import { emptyJobDraft } from '../job-model'

import {
  buildClassJobRows,
  missingGameDataNotice,
  buildUnclassifiedJobRows,
  rowPromotionTargets,
  toggleSelection,
  toggleVisibleSelection,
  visibleSelection,
  visibleUnclassifiedRows
} from './job-list-model'

describe('job list rows', () => {
  it('uses the representative name, linked IDs, and draft metadata', () => {
    const group: JobGroup = {
      source: 'taxonomy',
      classKey: 'hero',
      representativeJobId: '112',
      representativeName: '히어로',
      advancements: [
        { jobId: '000', jobName: '초보자', stage: 0, requiresReview: false },
        { jobId: '112', jobName: '검성', stage: 4, requiresReview: false }
      ]
    }
    const draft = {
      ...emptyJobDraft(group.advancements[1]),
      affiliation: '모험가',
      classGroup: [],
      mainStat: 'STR',
      subStat: 'DEX',
      primaryWeapons: ['sword', 'axe'],
      secondaryWeapons: ['medallion']
    }
    expect(
      buildClassJobRows(
        [group],
        [draft],
        [
          {
            key: 'sword',
            category: 'weapon',
            part: '한손검',
            classGroupKeys: [],
            handType: null,
            weaponConstant: null
          },
          {
            key: 'medallion',
            category: 'subWeapon',
            part: '메달',
            classGroupKeys: [],
            handType: null,
            weaponConstant: null
          }
        ]
      )
    ).toEqual([
      {
        jobId: '112',
        classKey: 'hero',
        confirmed: true,
        confirmationMissing: [],
        source: 'taxonomy',
        mainStat: 'STR',
        subStat: 'DEX',
        primaryWeapon: '한손검 +1',
        secondaryWeapon: '메달',
        jobName: '히어로',
        affiliation: '모험가',
        classGroup: '—',
        linkedJobIds: ['000', '112']
      }
    ])
    expect(buildClassJobRows([group], [])[0]).toMatchObject({
      affiliation: '모험가',
      mainStat: 'STR',
      subStat: 'DEX',
      primaryWeapon: '—',
      secondaryWeapon: '—'
    })
    expect(
      buildClassJobRows(
        [{ ...group, source: 'catalog', affiliation: '노바', classGroup: ['마법사'] }],
        [draft]
      )[0]
    ).toMatchObject({
      affiliation: '모험가',
      classGroup: '—',
      mainStat: 'STR',
      subStat: 'DEX'
    })
  })

  it('shows a pending primary weapon by name in the class row', () => {
    const job = { jobId: '112', jobName: '검성' }
    const group: JobGroup = {
      source: 'taxonomy',
      classKey: 'hero',
      representativeJobId: job.jobId,
      representativeName: '히어로',
      advancements: []
    }
    const pending = pendingWeaponOption({
      key: '550e8400-e29b-41d4-a716-446655440000',
      category: 'weapon',
      part: '새 검',
      englishName: 'New Sword',
      classGroupKeys: ['warrior'],
      handType: 'oneHanded',
      weaponConstant: '1.2',
      createdAt: '2026-12-10T00:00:00.000Z'
    })
    const draft = { ...emptyJobDraft(job), primaryWeapons: [pending.key] }
    expect(buildClassJobRows([group], [draft], [pending])[0].primaryWeapon).toBe('새 검')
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

describe('row promotion targets', () => {
  const rows = ['100', '110', '111', '112'].map((jobId) => ({
    jobId,
    jobName: jobId,
    hidden: false
  }))

  it('uses all checked rows in table order when a checked row is clicked', () => {
    expect(rowPromotionTargets(rows[1], rows, ['112', '100', '110'])).toEqual([
      rows[0],
      rows[1],
      rows[3]
    ])
  })

  it('uses only the clicked row for an unchecked row or a single selection', () => {
    expect(rowPromotionTargets(rows[2], rows, ['112', '100', '110'])).toEqual([rows[2]])
    expect(rowPromotionTargets(rows[2], rows, ['111'])).toEqual([rows[2]])
    expect(rowPromotionTargets(rows[2], rows, [])).toEqual([rows[2]])
  })
})

it('shows renamed stages until acknowledged for this version and keeps missing stage warnings', () => {
  const group: JobGroup = {
    source: 'database',
    classKey: 'hero',
    representativeName: '히어로',
    representativeJobId: '112',
    affiliation: '',
    classGroup: [],
    advancements: [],
    attachmentStages: [
      { jobId: '100', stage: 1 },
      { jobId: '112', stage: 4 }
    ]
  }
  const changes = {
    previousVersion: '1.2.420',
    added: [],
    removed: ['112'],
    renamed: [{ jobId: '100', oldName: '검사', jobName: '전사' }]
  }
  const row = (acknowledged: string[]) =>
    buildClassJobRows([group], [], [], { version: '1.2.421', changes, acknowledged })[0]
  expect(row(['1.2.420:100']).renamed).toEqual(changes.renamed)
  expect(row(['1.2.421:100']).renamed).toBeUndefined()
  expect(row(['1.2.421:100']).removed).toEqual(['112'])
})
it('explains why IDs cannot be connected for an empty version', () => {
  expect(missingGameDataNotice('1.2.421')).toBe(
    '1.2.421 게임 데이터가 DB에 없어 jobID를 연결할 수 없습니다. 직업 정보는 유지됩니다.'
  )
})
