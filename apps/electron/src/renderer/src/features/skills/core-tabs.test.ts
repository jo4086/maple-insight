import { describe, expect, it } from 'vitest'

import type { SkillSummary } from '../../../../shared/skill-data'

import { coreTab, coreTabRows } from './core-tabs'

const skill = (skillId: string, jobId: string): SkillSummary => ({
  skillId,
  jobId,
  skillName: 'n' + skillId,
  skillDesc: null,
  maxLevel: null,
  invisible: false,
  hyper: null,
  reqSkill: null,
  reqSkillLevel: null,
  reqLevel: null
})

const lists = { fifthSkill: ['400011001'], fifthCommon: ['400001008'], sixthEnhance: ['500004000'] }
const cores = [
  skill('400004000', '40000'),
  skill('400011001', '40001'),
  skill('400001008', '40000'),
  skill('500004000', '50000')
]
const job = [
  skill('1141000', '114'),
  skill('1141499', '114'),
  skill('1141500', '114'),
  skill('1121000', '112')
]

describe('coreTab', () => {
  it('모르는 값이면 첫 탭, 하위 탭이 없는 차수면 null', () => {
    expect(coreTab('5', null)).toBe('enhance')
    expect(coreTab('6', 'skill')).toBe('skill')
    expect(coreTab('6', 'common')).toBe('mastery')
    expect(coreTab('4', 'skill')).toBeNull()
  })
})

describe('coreTabRows', () => {
  const run = (stage: string, tab: string) =>
    coreTabRows(
      stage,
      tab,
      job,
      cores,
      [{ job: 'hero', core: '코어', skillIds: ['400004000'] }],
      lists,
      new Set(['114'])
    )

  it('5차: 강화 코어는 코어 이름을 제목으로, 스킬·공용은 목록 그대로', () => {
    const enhance = run('5', 'enhance')
    expect(enhance.rows.map((s) => s.skillId)).toEqual(['400004000'])
    expect(enhance.titles.get('400004000')).toBe('코어')
    expect(enhance.labels.get('400004000')).toBe('5차 · 강화 코어')
    expect(run('5', 'skill').rows.map((s) => s.skillId)).toEqual(['400011001'])
    expect(run('5', 'common').rows.map((s) => s.skillId)).toEqual(['400001008'])
  })

  it('6차: 1500 아래라도 스킬 코어 예외면 스킬 코어 탭', () => {
    const rows = (tab: string) =>
      coreTabRows(
        '6',
        tab,
        job,
        cores,
        [],
        { ...lists, sixthSkillExtra: ['1141499'] },
        new Set(['114'])
      ).rows.map((s) => s.skillId)
    expect(rows('mastery')).toEqual(['1141000'])
    expect(rows('skill')).toEqual(['1141499', '1141500'])
  })

  it('6차: <jobID>1500 미만은 마스터리, 이상은 스킬 코어, 강화는 50000', () => {
    expect(run('6', 'mastery').rows.map((s) => s.skillId)).toEqual(['1141000', '1141499'])
    expect(run('6', 'skill').rows.map((s) => s.skillId)).toEqual(['1141500'])
    expect(run('6', 'enhance').rows.map((s) => s.skillId)).toEqual(['500004000'])
    expect(run('6', 'skill').labels.get('1141500')).toBe('6차 · 스킬 코어')
  })
})
