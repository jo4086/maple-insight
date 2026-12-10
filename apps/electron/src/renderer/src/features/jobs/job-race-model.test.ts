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
  classGroup: '전사',
  race: 'demon-race'
}
const catalog: JobCatalog = {
  schemaVersion: 3,
  pendingWeaponTypes: [],
  customAffiliations: [],
  hiddenJobIds: [],
  promotedClasses: [],
  customRaces: [{ key: 'demon-race', label: '마족', createdAt: '2026-12-10T00:00:00.000Z' }]
}

describe('effectiveRaceLabel', () => {
  it.each([
    ['hero', '인간'],
    ['xenon', '제네로이드'],
    ['eunwol', '정령'],
    ['mercedes', '엘프'],
    ['luminous', '불명'],
    ['demon-slayer', '혼혈 마족'],
    ['demon-avenger', '혼혈 마족'],
    ['kaiser', '노바'],
    ['angelic-buster', '노바'],
    ['cadena', '노바'],
    ['kain', '노바'],
    ['zero', '초월자'],
    ['adele', '하이레프'],
    ['khali', '하이레프'],
    ['illium', '우든레프'],
    ['ark', '하프 스펙터'],
    ['len', '토끼 아니마'],
    ['lara', '양 아니마'],
    ['hoyoung', '백호 아니마']
  ])('shows the default for %s', (classKey, label) => {
    expect(effectiveRaceLabel('', { ...taxonomy, classKey })).toBe(label)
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
