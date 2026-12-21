import { expect, it } from 'vitest'

import {
  activateCompare,
  addCompare,
  closeCompare,
  collapseCompare,
  emptyCompare,
  MAX_COMPARE_MAINS,
  parseCompare
} from './skill-compare'

it('keeps a compare list per main skill and restores it when the main returns', () => {
  let s = addCompare(emptyCompare(), '100000', '100001')
  s = addCompare(s, '100000', '100002')
  s = addCompare(s, '200000', '200005')
  expect(s.entries['100000']).toEqual({
    tabs: ['100001', '100002'],
    active: '100002',
    collapsed: false
  })
  expect(s.entries['200000'].tabs).toEqual(['200005'])
  expect(s.order).toEqual(['200000', '100000'])
})

it('ignores the main itself, focuses an existing tab and unfolds on add', () => {
  let s = addCompare(emptyCompare(), '1', '2')
  s = addCompare(s, '1', '3')
  expect(addCompare(s, '1', '1')).toBe(s)
  s = collapseCompare(s, '1', true)
  s = addCompare(s, '1', '2')
  expect(s.entries['1']).toEqual({ tabs: ['2', '3'], active: '2', collapsed: false })
})

it('closing picks the neighbour tab and the last close drops the list', () => {
  let s = addCompare(emptyCompare(), '1', '2')
  s = addCompare(s, '1', '3')
  s = addCompare(s, '1', '4')
  s = activateCompare(s, '1', '3')
  s = closeCompare(s, '1', '3')
  expect(s.entries['1'].active).toBe('4')
  s = closeCompare(s, '1', '4')
  expect(s.entries['1'].active).toBe('2')
  s = closeCompare(s, '1', '2')
  expect(s.entries['1']).toBeUndefined()
  expect(s.order).toEqual([])
})

it('drops the oldest mains past the limit', () => {
  let s = emptyCompare()
  for (let i = 0; i <= MAX_COMPARE_MAINS; i++) s = addCompare(s, String(1000 + i), '9')
  expect(s.order).toHaveLength(MAX_COMPARE_MAINS)
  expect(s.entries['1000']).toBeUndefined()
  expect(s.entries[String(1000 + MAX_COMPARE_MAINS)]).toBeDefined()
})

it('reads stored state defensively', () => {
  const s = addCompare(addCompare(emptyCompare(), '1', '2'), '1', '3')
  expect(parseCompare(JSON.stringify(s))).toEqual(s)
  expect(parseCompare('not json')).toEqual(emptyCompare())
  expect(
    parseCompare(
      JSON.stringify({
        order: ['1', 'x', '5'],
        entries: {
          '1': { tabs: ['1', '2', '2', 'a'], active: '9' },
          x: { tabs: ['2'] },
          '5': { tabs: [] }
        }
      })
    )
  ).toEqual({ order: ['1'], entries: { '1': { tabs: ['2'], active: '2', collapsed: false } } })
})
