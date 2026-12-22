import { describe, expect, it } from 'vitest'

import type { SkillBond } from '../../../../shared/skill-bonds'

import { orderByBonds } from './bond-model'

const bond = (key: string, ids: string[], status: SkillBond['status'] = 'inferred'): SkillBond => ({
  key,
  tier: 'sixth',
  job: 'hero',
  jobName: '히어로',
  status,
  members: ids.map((skillId) => ({ skillId, skillName: 'n' + skillId, jobId: '114' }))
})
const id = (s: string) => s

describe('orderByBonds', () => {
  it('대표 자리에 대표와 구성을 연달아 놓고 띠 처음·끝을 표시한다', () => {
    const { rows, marks } = orderByBonds(['1', 'm2', '3', 'r', 'm1'], id, [
      bond('b', ['r', 'm1', 'm2'])
    ])
    expect(rows).toEqual(['1', '3', 'r', 'm1', 'm2'])
    expect(marks.get('r')).toMatchObject({ rep: true, first: true, last: false })
    expect(marks.get('m1')).toMatchObject({ rep: false, first: false, last: false })
    expect(marks.get('m2')).toMatchObject({ rep: false, first: false, last: true })
    expect(marks.has('1')).toBe(false)
  })

  it('대표가 목록에 없으면 구성은 제자리에서 띠만 붙는다', () => {
    const { rows, marks } = orderByBonds(['m1', 'x'], id, [bond('b', ['r', 'm1'])])
    expect(rows).toEqual(['m1', 'x'])
    expect(marks.get('m1')).toMatchObject({ rep: false, first: true, last: true })
  })

  it('같은 skillID가 두 결합에 있으면 먼저 나온 결합을 따른다', () => {
    const { rows, marks } = orderByBonds(['a', 's', 'b'], id, [
      bond('A', ['a', 's']),
      bond('B', ['b', 's'])
    ])
    expect(rows).toEqual(['a', 's', 'b'])
    expect(marks.get('s')?.bond.key).toBe('A')
    expect(marks.get('b')).toMatchObject({ rep: true, first: true, last: true })
  })
})
