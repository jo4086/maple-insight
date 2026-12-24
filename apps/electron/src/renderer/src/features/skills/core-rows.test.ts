import { describe, expect, it } from 'vitest'

import type { SkillBond } from '../../../../shared/skill-bonds'

import { orderByBonds, type BondMark } from './bond-model'
import { coreItems } from './core-rows'

const bond: SkillBond = {
  key: 'sixth:zero:1',
  tier: 'sixth',
  job: 'zero',
  jobName: '제로',
  status: 'confirmed',
  core: '마스터리 · 윈드 커터 VI / 기가 크래시 VI',
  members: [
    { skillId: '1', skillName: '윈드 커터 VI', jobId: '' },
    { skillId: '2', skillName: '윈드 스트라이크 VI', jobId: '' },
    { skillId: '3', skillName: '기가 크래시 VI', jobId: '' }
  ]
}

describe('coreItems', () => {
  const { rows, marks } = orderByBonds(['x', '1', '2', '3'], (s) => s, [bond])
  const items = (open: string[], force = false) =>
    coreItems(rows, (s) => s, marks, new Set(open), force).map((i) =>
      i.type === 'core' ? 'core:' + i.core.title + (i.open ? ' ▾' : ' ▸') : i.skill
    )
  it('닫힌 코어는 코어 행 하나, 펼치면 아래에 구성 행', () => {
    expect(items([])).toEqual(['x', 'core:윈드 커터 VI / 기가 크래시 VI ▸'])
    expect(items(['sixth:zero:1'])).toEqual([
      'x',
      'core:윈드 커터 VI / 기가 크래시 VI ▾',
      '1',
      '2',
      '3'
    ])
    expect(items([], true)).toHaveLength(5)
  })
  it('합성 아이콘은 제목의 두 이름', () => {
    const core = coreItems(rows, (s) => s, marks, new Set()).find((i) => i.type === 'core')
    expect(core?.type === 'core' && core.core.iconIds).toEqual(['1', '3'])
    expect(core?.type === 'core' && core.core.memberIds).toEqual(['1', '2', '3'])
  })
})

it('folds fifth enhancement cores with two or more skills into a core row', () => {
  const bond = {
    key: 'fifth:nightwalker:1',
    tier: 'fifth' as const,
    job: 'nightwalker',
    jobName: '나이트워커',
    status: 'inferred' as const,
    core: '쉐도우 배트 /래버너스 배트 강화',
    members: [
      { skillId: '1', skillName: '쉐도우 배트 강화', jobId: '40000' },
      { skillId: '2', skillName: '래버너스 배트 강화', jobId: '40000' }
    ]
  }
  const marks = new Map(['1', '2'].map((id) => [id, { bond } as BondMark]))
  const items = coreItems(['1', '2', '3'], (id) => id, marks, new Set())
  expect(
    items.map((i) => (i.type === 'core' ? [i.core.title, i.core.label, i.core.iconIds] : i.skill))
  ).toEqual([['쉐도우 배트/래버너스 배트 강화', '5차 · 강화 코어', ['1', '2']], '3'])
})
