import { expect, it } from 'vitest'

import type { SkillDetail } from '../../../../../shared/skill-groups'

import { skillTooltipModel, templatePieces } from './skill-tooltip-model'

const detail: SkillDetail = {
  skill: {
    skillName: '임프린트 VI',
    skillDesc: '',
    maxLevel: '30',
    reqSkill: '100',
    reqSkillLevel: '20'
  },
  h: {
    desc: '펫을 직접 부르지 않고 #c마력 흔적이 변경#되거나\\n자동으로 소환',
    h: '#c소환 공격# : #damage%의 데미지로 #attackCount번 공격\\n재사용 대기시간 #cooltime초, 데미지 #x%p 증가'
  },
  common: [
    { name: 'damage', value: '200+5*x' },
    { name: 'attackCount', value: '2' },
    { name: 'cooltime', value: '10' }
  ],
  levels: [],
  maxLevel: 30
}

const text = (line: { kind: string; text: string; next?: string; unit?: string }[]) =>
  line
    .map((p) =>
      p.kind === 'value' && p.next
        ? `${p.text}${p.unit ?? ''}>${p.next}${p.unit ?? ''}`
        : p.text + (p.kind === 'value' ? (p.unit ?? '') : '')
    )
    .join('')

it('fills h values at a level, keeps emphasis and splits lines', () => {
  const model = skillTooltipModel(detail, 9)
  expect(model.level).toBe(9)
  expect(model.compare).toBeNull()
  expect(model.effect.map(text)).toEqual([
    '소환 공격 : 245%의 데미지로 2번 공격',
    '재사용 대기시간 10초, 데미지 9%p 증가'
  ])
  expect(model.effect[0][0]).toEqual({ kind: 'emphasis', text: '소환 공격' })
  expect(model.desc.map(text)).toEqual([
    '펫을 직접 부르지 않고 마력 흔적이 변경되거나',
    '자동으로 소환'
  ])
  expect(model.reqSkillId).toBe('100')
  expect(model.reqSkillLevel).toBe(20)
})

it('shows both values with their unit only where the compare level differs', () => {
  const model = skillTooltipModel(detail, 9, 15)
  expect(model.compare).toBe(15)
  expect(model.effect.map(text)).toEqual([
    '소환 공격 : 245%>275%의 데미지로 2번 공격',
    '재사용 대기시간 10초, 데미지 9%p>15%p 증가'
  ])
})

it('clamps levels to 1..max', () => {
  const model = skillTooltipModel(detail, 99, 0)
  expect(model.level).toBe(30)
  expect(model.compare).toBe(1)
})

it('keeps other skill references as text', () => {
  const pieces = templatePieces(
    '#[400011003]x 참조, #damage%',
    new Map([['damage', '10']]),
    1,
    null
  )
  expect(pieces.map((p) => p.text).join('')).toBe('[400011003]x 참조, 10%')
})
