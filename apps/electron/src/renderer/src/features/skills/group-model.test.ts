import { expect, it } from 'vitest'

import type { Candidate } from '../../../../shared/skill-groups'
import { navigation } from '../navigation/model'

import {
  simpleCandidates,
  createAction,
  singleAction,
  visibility,
  filterSkills,
  listVisibilityAction,
  visibilityAction,
  inverse,
  memberAction
} from './group-model'

const members = ['001', '002'].map((skillId, jobId) => ({
  skillName: 'A',
  skillId,
  jobId: String(jobId)
}))
const group = {
  members,
  key: 'g001',
  name: 'A',
  revision: 2,
  note: null,
  hidden: true,
  hiddenReason: null,
  updatedAt: new Date(0)
}
const hidden = [{ ...members[0], skillId: '003', reason: null }]
const data = { groups: [group], hidden, candidates: [] }

it('places groups, skill values, cores, links and common skills after the skill list', () => {
  const item = navigation.find((i) => i.label === '스킬 데이터')
  expect(item && 'children' in item && item.children.map((i) => i.id)).toEqual([
    'skill-list',
    'skill-groups',
    'skill-stats',
    'skill-cores',
    'skill-links',
    'skill-common',
    'skill-editor',
    'patch-view',
    'patch-tooltips'
  ])
})
it('selects simple candidates and sends only DB member fields', () => {
  const row: Candidate = {
    name: 'A',
    kind: 'copy',
    jobCount: 2,
    formulaCount: 1,
    invisibleCount: 0,
    members: members.map((m) => ({ ...m, jobName: 'job', formula: 'x', invisible: false }))
  }
  expect(
    simpleCandidates([
      row,
      { ...row, name: 'B', kind: 'same' },
      { ...row, name: 'C', kind: 'diff' }
    ])
  ).toEqual(['A', 'B'])
  expect(createAction([row], true)).toEqual({
    changes: { create: [{ name: 'A', members }] },
    hideCreated: true
  })
  expect(singleAction([row])).toEqual({
    changes: { create: members.map((m) => ({ name: 'A', members: [m] })) }
  })
})
it('filters group and individual visibility separately from helper flags', () => {
  const state = visibility(data)
  const rows = ['001', '003', '004'].map((skillId) => ({
    skillId,
    invisible: skillId !== '001',
    skillDesc: skillId === '004' ? 'text' : ' '
  }))
  expect(filterSkills(rows, state.hidden, false, false, false)).toEqual({
    filteredSkills: [rows[2]],
    hiddenCount: 2,
    invisibleCount: 1
  })
  // invisible 숨기기: True를 뺀다. 설명 없음만과 함께면 001(False, 설명 없음)만 남는다.
  expect(filterSkills(rows, state.hidden, true, true, true)).toEqual({
    filteredSkills: [rows[0]],
    hiddenCount: 2,
    invisibleCount: 1
  })
  const action = visibilityAction([...members, ...hidden], state, false)
  expect(action.changes).toEqual({
    showGroups: [{ key: 'g001', expectedRevision: 2 }],
    showSkills: ['003']
  })
  expect(
    inverse(data, action, { changed: 2, groups: [{ ...group, revision: 3, hidden: false }] })
      .changes
  ).toMatchObject({ hideGroups: [{ key: 'g001', expectedRevision: 3 }], hideSkills: hidden })
})

it('hides skill-list rows as individual exclusions, taking them out of their groups', () => {
  const m = (skillId: string) => ({ skillId, skillName: 'S' + skillId, jobId: '1' })
  const two = { ...group, key: 'g2', revision: 4, members: [m('01'), m('02')] }
  const one = { ...group, key: 'g1', revision: 1, members: [m('03')] }
  const owners = new Map([
    ['01', two],
    ['02', two],
    ['03', one]
  ])
  expect(
    listVisibilityAction([m('01'), m('03'), m('04')], owners, new Set(), true).changes
  ).toEqual({
    delete: [{ key: 'g1', expectedRevision: 1 }],
    update: [{ key: 'g2', expectedRevision: 4, removeMembers: ['01'] }],
    hideSkills: ['01', '03', '04'].map((id) => ({ ...m(id), reason: '인게임 미노출' }))
  })
  expect(listVisibilityAction([m('01'), m('05')], owners, new Set(['05']), false).changes).toEqual({
    showSkills: ['05']
  })
})

it('moves checked members out of a group as candidates, singles, a new group or exclusions', () => {
  const m = (skillId: string) => ({ skillId, skillName: 'S' + skillId, jobId: '1' })
  const group = {
    key: 'g1',
    name: '잠재 개방',
    hidden: false,
    hiddenReason: null,
    note: null,
    revision: 3,
    updatedAt: new Date(0),
    members: [m('1'), m('2'), m('3')]
  }
  const ref = { key: 'g1', expectedRevision: 3 }
  expect(memberAction(group, [m('1')], 'release').changes).toEqual({
    update: [{ ...ref, removeMembers: ['1'] }]
  })
  expect(memberAction(group, [m('1'), m('2')], 'split').changes.create).toEqual([
    { name: 'S1', members: [m('1'), m('2')] }
  ])
  expect(memberAction(group, [m('2')], 'single').changes.create).toEqual([
    { name: 'S2', members: [m('2')] }
  ])
  // 전부 체크하면 묶음을 해체하고 옮긴다.
  const all = memberAction(group, group.members, 'exclude').changes
  expect(all.delete).toEqual([ref])
  expect(all.hideSkills?.map((h) => [h.skillId, h.reason])).toEqual([
    ['1', '제외'],
    ['2', '제외'],
    ['3', '제외']
  ])

  // 일부를 제외한 뒤 되돌리면 구성을 다시 넣고 묶음은 보이게 둔다.
  const action = memberAction(group, [m('3')], 'exclude')
  const after = { ...group, revision: 4, members: [m('1'), m('2')] }
  const undo = inverse({ groups: [group], hidden: [], candidates: [] }, action, {
    groups: [after],
    changed: 2
  }).changes
  expect(undo.update).toEqual([
    {
      key: 'g1',
      expectedRevision: 4,
      name: '잠재 개방',
      removeMembers: undefined,
      addMembers: [m('3')]
    }
  ])
  expect(undo.showSkills).toEqual(['3'])
  expect(undo.showGroups).toEqual([{ key: 'g1', expectedRevision: 4 }])
})
