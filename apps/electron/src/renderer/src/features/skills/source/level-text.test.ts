import { expect, it } from 'vitest'

import type { SkillDetail } from '../../../../../shared/skill-groups'

import { emphasisLikeRaw, levelText } from './level-text'

it('treats #label# in h as emphasis like #clabel# in the raw text', () => {
  const detail = {
    h: { h: '#일반 상태# : #time초 동안 지속, 크리티컬 #cr%' },
    common: [
      { name: 'time', value: '15+d(x/6)' },
      { name: 'cr', value: '50' }
    ],
    levels: [{ level: 1, desc: '#c일반 상태# : 15초 동안 지속, 크리티컬 50%' }]
  } as unknown as SkillDetail
  const { plain, raw } = levelText(detail, 1)
  expect(plain).toBe(raw)
})

it('keeps existing #c…# emphasis and does not wrap the text after its closing #', () => {
  const detail = {
    h: {
      h: '#c[소용돌이]#: 최대 #x명\\n#c[전기 지역]#: 최대 #u명, 크리티컬 #cr%\\n#일반 상태# : #u명'
    },
    common: [
      { name: 'x', value: '3' },
      { name: 'u', value: '5' },
      { name: 'cr', value: '50' }
    ],
    levels: [
      {
        level: 1,
        desc: '#c[소용돌이]#: 최대 3명\\n#c[전기 지역]#: 최대 5명, 크리티컬 50%\\n#c일반 상태# : 5명'
      }
    ]
  } as unknown as SkillDetail
  const { plain, raw } = levelText(detail, 1)
  expect(plain).toBe(raw)
})

it('keeps variables inside #c emphasis and skill references', () => {
  expect(emphasisLikeRaw('귀환\\n#c재사용 대기시간 #cooltime초')).toBe(
    '귀환\\n#c재사용 대기시간 #cooltime초'
  )
  expect(emphasisLikeRaw('최종 데미지 #[400011003]x%, #일반 상태# : #time초')).toBe(
    '최종 데미지 #[400011003]x%, #c일반 상태# : #time초'
  )
})
