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

it('matches the raw text for raw-style emphasis, lone # before digits or a newline and a trailing #', () => {
  // h가 이미 원문식으로 쓴 강조(#c15마리#, #cNPC…#)는 닫는 #에 c를 붙이지 않는다.
  expect(emphasisLikeRaw('최대 #c15마리#의 적을 #c1000%의 데미지#로')).toBe(
    '최대 #c15마리#의 적을 #c1000%의 데미지#로'
  )
  expect(emphasisLikeRaw('#cNPC대화/채집 단축키#로 사용, #cCtrl#로')).toBe(
    '#cNPC대화/채집 단축키#로 사용, #cCtrl#로'
  )
  // 짝 없는 #은 숫자 · 줄바꿈 앞에서도 #c가 된다(코스믹 매터, 프리드의 가호).
  expect(emphasisLikeRaw('#c암흑 물질# : #x%의 데미지로 #u2번 공격#\\n재사용')).toBe(
    '#c암흑 물질# : #x%의 데미지로 #u2번 공격#c\\n재사용'
  )
  expect(emphasisLikeRaw('#4중첩# : 공격력 증가')).toBe('#c4중첩# : 공격력 증가')
  // 맨 끝의 짝 없는 #은 빠진다(서클 오브 마나Ⅱ).
  expect(emphasisLikeRaw('3번 공격#')).toBe('3번 공격')
  // 끝 공백은 비교하지 않는다.
  const detail = {
    h: { h: '공격 횟수 1 증가\t' },
    common: [],
    levels: [{ level: 1, desc: '공격 횟수 1 증가 ' }]
  } as unknown as SkillDetail
  expect(levelText(detail, 1).differs).toBe(false)
})
