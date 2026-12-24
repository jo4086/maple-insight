import { describe, expect, it } from 'vitest'

import type { SkillBond } from '../../../../shared/skill-bonds'

import { orderByBonds, partPinned, withLinks, withParts } from './bond-model'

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

describe('withParts · partPinned', () => {
  const parts = [
    {
      job: 'shadower',
      jobName: '섀도어',
      parent: '4241507',
      parentName: '무아지경',
      members: [
        { skillId: '4241508', skillName: '암살 : 멸', show: true },
        { skillId: '4241510', skillName: '분쇄 : 멸', show: false }
      ]
    },
    {
      job: 'hero',
      jobName: '히어로',
      parent: 'r',
      parentName: '오라 블레이드 VI',
      members: [{ skillId: 'p', skillName: '파이널 블레이드', show: true }]
    },
    {
      job: 'ark',
      jobName: '아크',
      parent: '155141508',
      parentName: '원초의 격류',
      promoted: true,
      members: []
    }
  ]
  it('부모가 결합에 있으면 그 결합의 부모 바로 아래에 부속으로 붙이고, 없으면 부속 결합을 만든다', () => {
    const bonds = withParts([bond('b', ['r', 'm1'])], parts)
    expect(bonds.map((b) => b.key)).toEqual(['b', 'part:4241507'])
    expect(bonds[0].members.map((m) => [m.skillId, !!m.part])).toEqual([
      ['r', false],
      ['p', true],
      ['m1', false]
    ])
    expect(bonds[1]).toMatchObject({ kind: 'part' })
    expect(bonds[1].members.map((m) => m.skillId)).toEqual(['4241507', '4241508'])
    const { marks } = orderByBonds(['r', 'm1', 'p'], id, bonds)
    expect(marks.get('p')).toMatchObject({ part: true, tone: 'part' })
    expect(marks.get('m1')).toMatchObject({ part: false, tone: 'member', last: true })
  })
  it('보이는 부속과 올린 부모를 고정한다', () => {
    expect(partPinned(parts)).toEqual(['4241508', 'p', '155141508'])
  })
})

describe('같은 이름 사본과 띠 색', () => {
  type R = { id: string; name: string; inv: boolean }
  const r = (id: string, name: string, inv = false): R => ({ id, name, inv })
  const opts = { nameOf: (x: R) => x.name, invisibleOf: (x: R) => x.inv }
  it('히어로: 대표 녹 → 부속 주황 → 구성 연두, invisible 사본은 원본 아래 하위 행', () => {
    const rows = [
      r('1003', '오라 블레이드 VI'),
      r('1004', '파이널 블레이드', true),
      r('1005', '퓨리어스 엣지', true),
      r('1006', '퓨리어스 엣지')
    ]
    const bonds = withParts(
      [
        {
          key: 'b',
          tier: 'sixth',
          job: 'hero',
          jobName: '히어로',
          status: 'confirmed',
          members: [
            { skillId: '1003', skillName: '오라 블레이드 VI', jobId: '' },
            { skillId: '1006', skillName: '퓨리어스 엣지', jobId: '' }
          ]
        }
      ],
      [
        {
          job: 'hero',
          jobName: '히어로',
          parent: '1003',
          parentName: '오라 블레이드 VI',
          members: [{ skillId: '1004', skillName: '파이널 블레이드', show: true }]
        }
      ]
    )
    const { rows: out, marks, copies } = orderByBonds(rows, (x) => x.id, bonds, opts)
    expect(out.map((x) => x.id)).toEqual(['1003', '1004', '1006', '1005'])
    expect(out.map((x) => marks.get(x.id)?.tone)).toEqual(['rep', 'part', 'member', 'member'])
    expect(marks.get('1005')?.tone).toBe('member')
    expect(marks.get('1005')?.copyOf).toBe('1006')
    expect(copies.get('1006')).toEqual({ kind: 'visible', first: true, last: false })
    expect(copies.get('1005')).toEqual({ kind: 'invisible', first: false, last: true })
    expect(copies.has('1003')).toBe(false)
    expect(marks.get('1003')?.first && marks.get('1005')?.last && !marks.get('1006')?.last).toBe(
      true
    )
  })
})

describe('withLinks', () => {
  const rows = ['1', '2', '3', '4', '5'].map((skillId) => ({ skillId }))
  const core: SkillBond = {
    key: 'sixth:hoyoung:1',
    tier: 'sixth',
    job: 'hoyoung',
    jobName: '호영',
    status: 'confirmed',
    core: '마스터리 · 토파류 : 지 VI / 여의선 : 인 VI',
    members: [
      { skillId: '1', skillName: '토파류 : 지 VI', jobId: '' },
      { skillId: '3', skillName: '여의선 : 인 VI', jobId: '' },
      // 예전 추측: 허/실을 코어 구성으로 넣음
      { skillId: '2', skillName: '토파류 : 허/실 VI', jobId: '' }
    ]
  }
  const link = (skillId: string, partnerId: string, kind: 'level' | 'trigger' = 'level') => ({
    job: 'hoyoung',
    skillId,
    skillName: 's' + skillId,
    partnerId,
    partnerName: 'p' + partnerId,
    kind
  })

  it('관계 스킬을 다른 자리에서 빼고 짝 바로 아래에 접지 않는 행으로 놓는다', () => {
    const bonds = withLinks([core], [link('2', '1')])
    expect(bonds[0].members.map((m) => m.skillId)).toEqual(['1', '2', '3'])
    const { marks } = orderByBonds(rows, (r) => r.skillId, bonds)
    expect(marks.get('2')).toMatchObject({
      part: false,
      link: { kind: 'level', partnerName: 'p1' }
    })
  })

  it('짝이 결합에 없으면 link 결합을 만들고 대표 띠 색을 쓰지 않는다', () => {
    const bonds = withLinks([], [link('5', '4', 'trigger')])
    expect(bonds[0]).toMatchObject({ key: 'link:4', kind: 'link' })
    const { rows: out, marks } = orderByBonds(rows, (r) => r.skillId, bonds)
    expect(out.map((r) => r.skillId)).toEqual(['1', '2', '3', '4', '5'])
    expect(marks.get('4')?.tone).toBe('member')
    expect(marks.get('5')?.link?.kind).toBe('trigger')
  })

  it('짝의 부속 뒤에 놓는다', () => {
    const bonds = withLinks(
      withParts(
        [],
        [
          {
            job: 'shadower',
            jobName: '',
            parent: '1',
            parentName: '절개',
            members: [{ skillId: '3', skillName: '절개 : 멸', show: true }]
          }
        ]
      ),
      [link('2', '1', 'trigger')]
    )
    expect(bonds[0].members.map((m) => m.skillId)).toEqual(['1', '3', '2'])
  })

  it('관계 스킬의 부속은 관계 스킬과 함께 옮긴다', () => {
    const bonds = withLinks(
      withParts(
        [core],
        [
          {
            job: 'hoyoung',
            jobName: '',
            parent: '2',
            parentName: '토파류 : 허/실 VI',
            members: [{ skillId: '5', skillName: '강화형', show: true }]
          }
        ]
      ),
      [link('2', '1')]
    )
    expect(bonds.map((b) => b.members.map((m) => m.skillId))).toEqual([['1', '2', '5', '3']])
  })
})
