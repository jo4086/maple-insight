// @vitest-environment jsdom
import { expect, it } from 'vitest'

import { setFamilies } from '../../../../../shared/equipment-browser'

import {
  addRecent,
  applyRange,
  filterOptions,
  indexRows,
  rangeIds,
  restore,
  save,
  searchRows
} from './filters'

it('역방향도 양 끝을 포함해 선택한다', () => {
  const rows = [3, 9, 4, 2].map((id) => ({ id }))
  expect([...rangeIds(rows, 3, 1)]).toEqual([9, 4, 2])
  expect([...rangeIds(rows, 1, 1)]).toEqual([9])
})
it('숨긴 장비 ID 복원', () => {
  save('hidden', [10, 20])
  expect(restore('hidden')).toEqual([10, 20])
  localStorage.removeItem('equipment-browser:hidden')
})
it('최근 검색은 중복을 앞으로 옮기고 20건까지만 남긴다', () => {
  const list = Array.from({ length: 21 }, (_, i) => String(i)).reduce(addRecent, [] as string[])
  expect(list).toHaveLength(20)
  expect(addRecent(list, ' 1 ')).toEqual(['1', ...list.slice(0, -1)])
})

it('세트 계열 체크는 계열 장비가 있는 탭에만 보이고 해제된 계열의 수량을 유지한다', () => {
  const rows = indexRows(
    [1, 2, 3].map((id) => ({
      id,
      name: '모자',
      category: 'Cap',
      gearType: 'cap',
      reqLevel: 160,
      cash: false,
      setItemId: id === 3 ? 2 : 1
    })),
    { 1: '앱솔랩스 세트', 2: '루타비스 세트' }
  )
  const hidden = new Set([1])
  const result = filterOptions(rows, '방어구', '방어구', true, hidden, false, ['루타비스'])
  expect(result.matches.map((row) => row.id)).toEqual([3])
  expect(result.familyOptions).toContainEqual({ name: '앱솔랩스', count: 1 })
  expect(result.options[0].label).toBe('방어구 (1)')
  expect(filterOptions(rows, '방어구', '방어구', false, hidden, false, []).matches).toHaveLength(2)
  expect(
    filterOptions(rows, '무기', '한손무기', true, hidden, false, []).familyOptions
  ).toHaveLength(6)
  for (const section of ['장신구', '기타', '보조무기']) {
    expect(
      filterOptions(
        rows,
        section === '보조무기' ? '무기' : '방어구',
        section,
        true,
        hidden,
        false,
        setFamilies.map(([name]) => name)
      ).familyOptions
    ).toEqual([])
  }
})

it('클릭 · 끌기는 이전 선택을 유지하고 범위를 더하거나 뺀다', () => {
  const rows = [1, 2, 3, 4, 5, 6].map((id) => ({ id }))
  const first = applyRange(new Set(), rows, 0, 1, true)
  const second = applyRange(first, rows, 4, 5, true)
  expect([...second].sort()).toEqual([1, 2, 5, 6])
  expect([...applyRange(second, rows, 1, 4, false)].sort()).toEqual([1, 6])
})

it('요구 레벨 오름차순이 기본이고 내림차순으로 바꿀 수 있다(같은 레벨은 ID 순)', () => {
  const rows = [
    { id: 3, name: '가', kind: '모자', reqLevel: 200 },
    { id: 2, name: '나', kind: '모자', reqLevel: 150 },
    { id: 1, name: '다', kind: '모자', reqLevel: 200 }
  ] as unknown as Parameters<typeof searchRows>[0]
  expect(searchRows(rows, '전체', '').map((r) => r.id)).toEqual([2, 1, 3])
  expect(searchRows(rows, '전체', '', 'desc').map((r) => r.id)).toEqual([1, 3, 2])
})
