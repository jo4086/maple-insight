import { describe, expect, it } from 'vitest'

import {
  evaluateSkillFormula,
  formatSkillNumber,
  isLevelDependent,
  skillVariableValue
} from './skill-formula'

describe('evaluateSkillFormula', () => {
  it.each([
    ['100+5*x', 3, 115],
    ['3+u(x/2)', 3, 5],
    ['15-2*d(x/2)', 5, 11],
    ['2*(x-6)*log7(x)', 7, 2],
    ['10+10*x+10*(x-6)*log7(x)', 49, 1360],
    ['log20(x)', 19, 0],
    ['log20(x)', 20, 1],
    ['-x+10', 4, 6],
    [' 20 ', 1, 20]
  ])('%s at level %i = %d', (formula, level, expected) => {
    expect(evaluateSkillFormula(formula, level)).toBe(expected)
  })

  it.each(['', 'speedLevel', '5*', '(x', 'x)', '2*y', '스킬값'])('rejects %j', (formula) => {
    expect(evaluateSkillFormula(formula, 1)).toBeUndefined()
  })
})

it('uses a common item named x before the level', () => {
  expect(skillVariableValue('x', new Map([['x', '12*x']]), 2)).toBe(24)
  expect(skillVariableValue('x', new Map(), 2)).toBe(2)
  expect(skillVariableValue('time', new Map(), 2)).toBeUndefined()
})

it('formats decimals without float noise', () => {
  expect(formatSkillNumber(40 + 5 / 6)).toBe('40.833333')
  expect(formatSkillNumber(0.1 + 0.2)).toBe('0.3')
})

it('tells level-dependent variables from constants', () => {
  const common = new Map([
    ['damage', '100+5*x'],
    ['mobCount', '6'],
    ['cooltime', 'u(30/2)'],
    ['time', 'log20(x)']
  ])
  expect(isLevelDependent('damage', common)).toBe(true)
  expect(isLevelDependent('time', common)).toBe(true)
  expect(isLevelDependent('mobCount', common)).toBe(false)
  expect(isLevelDependent('cooltime', common)).toBe(false)
  expect(isLevelDependent('x', new Map())).toBe(true)
})
