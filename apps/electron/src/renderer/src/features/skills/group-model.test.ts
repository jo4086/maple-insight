import { expect, it } from 'vitest'

import type { Candidate } from '../../../../shared/skill-groups'
import { navigation } from '../navigation/model'

import {
  simpleCandidates,
  createAction,
  singleAction,
  visibility,
  filterSkills,
  visibilityAction,
  inverse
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

it('places groups and the 5th/6th-job cores after the skill list', () => {
  const item = navigation.find((i) => i.label === '스킬 데이터')
  expect(item && 'children' in item && item.children.map((i) => i.id)).toEqual([
    'skill-list',
    'skill-groups',
    'skill-fifth',
    'skill-sixth',
    'skill-editor'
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
    hiddenCount: 2
  })
  expect(filterSkills(rows, state.hidden, true, true, true).filteredSkills).toEqual([rows[1]])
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
