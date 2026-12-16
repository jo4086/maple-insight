import { expect, it, vi } from 'vitest'

import { candidates, indexDetails, indexSkills } from '../services/skill-groups'

import { applyGroups, groupError, registerSkillGroupHandlers } from './skill-groups'

const members = [
  { skillId: '0001', jobId: '0', skillName: 'A' },
  { skillId: '10001', jobId: '1', skillName: 'A' }
]
const group = {
  key: 'g0001',
  revision: 1,
  hidden: false,
  hiddenReason: null,
  note: null,
  name: 'A',
  updatedAt: new Date(0),
  members
}

it('classifies remaining cross-job names by suffix then canonical formula set', () => {
  const rows = ['A', 'B', 'C', ' ', 'D'].flatMap((skillName, i) =>
    [0, 1].map((j) => ({
      skillName,
      jobID: i === 4 ? '0' : String(j),
      skillID: i === 0 ? members[j].skillId : String(20000 + i * 10 + j)
    }))
  )
  const common = ['20010', '20011', '20020', '20021'].flatMap((skillID, i) => {
    const pair = [
      { skillID, commonName: 'x', commonValue: i === 3 ? '2' : '1' },
      { skillID, commonName: 'y', commonValue: '3' }
    ]
    return i % 2 ? pair.reverse() : pair
  })
  const index = indexSkills(rows, common, [])
  expect(candidates(index, []).map((r) => [r.name, r.kind, r.formulaCount])).toEqual([
    ['A', 'copy', 1],
    ['B', 'same', 1],
    ['C', 'diff', 2]
  ])
  expect(candidates(index, [group]).map((r) => r.name)).toEqual(['B', 'C'])
})
it('maps conflicts, validation items and private DB errors', () => {
  expect(groupError(Object.assign(new Error(), { name: 'SkillGroupConflictError' }))).toContain(
    '새로고침'
  )
  expect(
    groupError(
      Object.assign(new Error('create[1]: invalid'), { name: 'SkillGroupValidationError' })
    )
  ).toContain('create[1]')
  expect(groupError(new Error('private'))).not.toContain('private')
})
it('creates and hides (or restores) groups in one DB call', async () => {
  const applySkillGroupChanges = vi
    .fn()
    .mockResolvedValue({ groups: [group], changed: 1, unchanged: 0 })
  const db = { applySkillGroupChanges, listHiddenSkills: vi.fn(), listSkillGroups: vi.fn() }
  await applyGroups(db, { changes: { create: [{ name: 'A', members }] }, hideCreated: true })
  expect(applySkillGroupChanges).toHaveBeenCalledOnce()
  expect(applySkillGroupChanges.mock.calls[0][0].create).toMatchObject([
    { name: 'A', hidden: true, hiddenReason: null }
  ])
  await applyGroups(db, {
    changes: { create: [{ name: 'A', members }] },
    restore: [{ ...group, hidden: true, hiddenReason: '탈것', note: '메모' }]
  })
  expect(applySkillGroupChanges.mock.calls[1][0].create).toMatchObject([
    { hidden: true, hiddenReason: '탈것', note: '메모' }
  ])
})

it('checks skill IDs against the current version and supplies authoritative metadata', async () => {
  const handle = vi.fn()
  const applySkillGroupChanges = vi.fn().mockResolvedValue({ groups: [], changed: 1, unchanged: 0 })
  const index = indexSkills([{ skillID: '0001', jobID: '0', skillName: 'A' }], [], [])
  registerSkillGroupHandlers(
    { ipcMain: { handle }, resolveManagedDataRoot: () => '' } as unknown as Parameters<
      typeof registerSkillGroupHandlers
    >[0],
    async () => ({ listSkillGroups: vi.fn(), listHiddenSkills: vi.fn(), applySkillGroupChanges }),
    async () => index
  )
  const apply = handle.mock.calls.find(([name]) => name === 'skill-groups:apply')![1]
  const submit = (skillId: string) =>
    apply(null, '1.2.421', { changes: { hideSkills: [{ skillId, skillName: '', jobId: '' }] } })
  await expect(submit('9999')).rejects.toThrow('9999')
  expect(applySkillGroupChanges).not.toHaveBeenCalled()
  await submit('0001')
  expect(applySkillGroupChanges).toHaveBeenCalledWith({ hideSkills: [members[0]] })
})

it('keeps two same-job remainders of a cross-job candidate until fewer than two remain', () => {
  const rows = [...members, { ...members[0], skillId: '002' }, { ...members[0], skillId: '003' }]
  const index = indexSkills(
    rows.map((m) => ({ skillID: m.skillId, skillName: m.skillName, jobID: m.jobId })),
    [],
    []
  )
  expect(candidates(index, [])[0].members).toHaveLength(4)
  expect(candidates(index, [group])[0].members.map((m) => m.skillId)).toEqual(['002', '003'])
  expect(candidates(index, [{ ...group, members: rows.slice(0, 3) }])).toEqual([])
})
it('indexes raw detail by exact skillID including leading zeros', () => {
  const skill = { skillID: '001', maxLevel: '3' }
  const h = { skillID: '001', desc: '설명' }
  const index = indexDetails([
    [skill],
    [h],
    [{ skillID: '001', commonName: 'x', commonValue: '2*x' }],
    [
      { skillID: '1', level: '1', levelDesc: 'other' },
      { skillID: '001', level: '2', levelDesc: '둘' }
    ]
  ])
  expect(index.get('001')).toEqual({
    skill,
    h,
    common: [{ name: 'x', value: '2*x' }],
    levels: [{ level: 2, desc: '둘' }],
    maxLevel: 3
  })
})
