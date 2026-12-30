import { expect, it } from 'vitest'

import {
  classifyEquipment,
  equipmentFamily,
  isMainEquipment,
  matchesJobs
} from './equipment-browser'

it.each([
  ['데스티니 세이버', 1302373, 'Weapon', 'ohSword', false, '무기', '한손무기', '한손검'],
  ['블랙 카르트', 1352108, 'Weapon', 'card', false, '무기', '보조무기', '카드'],
  ['172 계열 보석', 1721400, 'Weapon', 'cygnusGem', false, '무기', '보조무기', '보석'],
  ['방패', 1092000, 'Shield', 'shield', false, '무기', '보조무기', '방패'],
  ['앱솔랩스 시프캡', 1004425, 'Cap', 'cap', false, '방어구', null, '모자'],
  ['캐시 모자', 1000000, 'Cap', 'cap', true, '캐시', null, '모자'],
  ['아케인심볼', 1712001, 'ArcaneForce', 'arcaneSymbol', false, '장신구', null, '아케인 심볼'],
  ['프라임 심볼', 1715000, 'AuthenticForce', '171', false, '장신구', null, '프라임 어센틱심볼']
] as const)('%s 분류', (_, id, category, gearType, cash, group, weapon, kind) => {
  expect(classifyEquipment({ id, category, gearType, cash })).toEqual({ group, weapon, kind })
})

it.each([
  ['앱솔랩스 시프캡', 'Cap', 'cap', 160, '앱솔랩스 세트(도적)', true],
  ['도전자의 세이버', 'Weapon', 'ohSword', 150, '도전자의 장비 세트(전사)', true],
  ['드래곤테일 타나토스', 'Weapon', 'staff', 140, '드래곤테일 세트', false],
  ['제네시스 창세검', 'Weapon', 'longSword', 200, '', true],
  ['리스트레인트 링', 'Ring', 'ring', 110, '', true],
  ['블랙 카르트', 'Weapon', 'card', 100, '', true],
  ['파란색 털모자', 'Cap', 'cap', 0, '', false],
  ['', 'Cap', 'cap', 160, '앱솔랩스 세트', false],
  ['심장', 'Mechanic', 'machineHeart', 0, '', true],
  ['반지', 'Ring', 'ring', 99, '', false],
  ['더미', 'Weapon', '169', 150, '루타비스 세트', false]
] as const)('%s 주력 여부', (name, category, gearType, reqLevel, set, expected) => {
  expect(isMainEquipment({ name, category, gearType, reqLevel, cash: false, id: 1 }, set)).toBe(
    expected
  )
})

it.each([
  ['검', '루타비스 세트(전사)', '루타비스'],
  ['도전자의 세이버', '도전자의 장비 세트(전사)', '도전자'],
  ['검', '앱솔랩스 세트(전사)', '앱솔랩스'],
  ['검', '아케인셰이드 세트(전사)', '아케인셰이드'],
  ['검', '에테르넬 세트(전사)', '에테르넬'],
  ['제네시스 창세검', '', '에테르넬'],
  ['봉인된 제네시스 창세검', '루타비스 세트', '에테르넬'],
  ['데스티니 세이버', '', '에테르넬'],
  ['검', '이벤트 루타비스 세트', null]
])('%s / %s 세트 계열', (name, set, expected) => {
  expect(
    equipmentFamily(
      { id: 1, category: 'Weapon', gearType: 'ohSword', name, cash: false, reqLevel: 200 },
      set
    )
  ).toBe(expected)
})

it('직업 체크: 공용 · 초보자 장비는 늘 보이고 비트가 하나라도 맞으면 보인다', () => {
  expect(matchesJobs(0, [])).toBe(true)
  expect(matchesJobs(-1, [])).toBe(true)
  expect(matchesJobs(8, ['도적'])).toBe(true)
  expect(matchesJobs(8, ['전사', '해적'])).toBe(false)
  expect(matchesJobs(1 | 16, ['해적'])).toBe(true)
})
