// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'

import { readHyperPicks, toggleHyperPick } from './hyper-picks'

beforeEach(() => localStorage.clear())

it('직업마다 최대 5개까지 저장한다', () => {
  for (const id of ['1', '2', '3', '4', '5', '6']) toggleHyperPick('hero', id, true)
  expect(readHyperPicks('hero')).toEqual(['1', '2', '3', '4', '5'])
  expect(readHyperPicks('paladin')).toEqual([])
  toggleHyperPick('hero', '3', false)
  expect(toggleHyperPick('hero', '6', true)).toEqual(['1', '2', '4', '5', '6'])
})
