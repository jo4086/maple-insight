import { expect, it } from 'vitest'

import { combatOrdersBonus } from './combat-orders'

it('레벨 데이터가 maxLevel + 2까지 있으면 +1, 팔라딘 계열은 +2', () => {
  expect(combatOrdersBonus('1120003', 30, 32)).toBe(1)
  expect(combatOrdersBonus('1220010', 30, 32)).toBe(2)
  expect(combatOrdersBonus('1110009', 10, 10)).toBe(0)
  expect(combatOrdersBonus('1141002', 30, 31)).toBe(0)
})
