import { describe, expect, it } from 'vitest'

import type { JobCatalog } from '../../../../shared/job-catalog'
import type { JobGroup } from '../../../../shared/job-data'

import { effectiveRaceLabel } from './job-race-model'

const taxonomy: JobGroup = {
  source: 'taxonomy',
  classKey: 'hero',
  representativeJobId: '112',
  representativeName: '히어로',
  advancements: []
}
const promoted: JobGroup = {
  ...taxonomy,
  source: 'catalog',
  classKey: 'app-example',
  affiliation: '데몬',
  classGroup: ['전사'],
  race: 'demon-race'
}
const catalog: JobCatalog = {
  schemaVersion: 7,
  acknowledgedJobChanges: [],
  pendingConfirmations: {},
  pendingKeyChanges: {},
  pendingEdits: {},
  migratedJobRecords: [],
  pendingAttachments: [],
  pendingDeactivations: [],
  pendingWeaponTypes: [],
  customAffiliations: [],
  hiddenJobIds: [],
  promotedClasses: [],
  customRaces: [{ key: 'demon-race', label: '마족', createdAt: '2026-12-10T00:00:00.000Z' }]
}

describe('effectiveRaceLabel', () => {
  it('reads the database race key and its DB label', () => {
    const xenon: JobGroup = { ...promoted, source: 'database', classKey: 'xenon', race: 'db-race' }
    expect(
      effectiveRaceLabel(undefined, xenon, catalog, [{ key: 'db-race', label: 'DB 종족' }])
    ).toBe('DB 종족')
    expect(effectiveRaceLabel('', xenon, catalog)).toBe('미등록')
    expect(effectiveRaceLabel(undefined, taxonomy, catalog)).toBe('미등록')
  })

  it('prioritizes the draft race over promotion or taxonomy', () => {
    expect(effectiveRaceLabel('elf', promoted, catalog)).toBe('엘프')
    expect(effectiveRaceLabel('demon-race', taxonomy, catalog)).toBe('마족')
  })

  it('uses the promoted race and leaves unassigned app classes and raw jobs unregistered', () => {
    expect(effectiveRaceLabel(undefined, promoted, catalog)).toBe('마족')
    expect(effectiveRaceLabel('', { ...promoted, race: '' }, catalog)).toBe('미등록')
    expect(effectiveRaceLabel('', null, catalog)).toBe('미등록')
  })
})
