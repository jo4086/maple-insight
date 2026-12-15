import { describe, expect, it, vi } from 'vitest'

import { buildContext } from './compare-context'

const job = { field: 'jobID', id: '1412', deleted: false } as const
const skill = { field: 'skillID', id: '14121004', deleted: false } as const
const load = vi.fn<Parameters<typeof buildContext>[0]>(async (side, file) => {
  const old = side === 'base'
  switch (file) {
    case 'ms_job.json':
      return [
        { jobID: '1412', jobName: '전직 이름' },
        { jobID: '1', jobName: old ? '이전' : '신규' },
        ...(old ? [{ jobID: '2', jobName: '삭제됨' }] : [])
      ]
    case 'ms_skill.json':
      return [
        {
          skillID: skill.id,
          skillName: old ? '이전 스킬' : '쉐도우 스티치',
          jobID: job.id,
          maxLevel: '30'
        }
      ]
    case 'ms_skillH.json':
      return [{ skillID: skill.id, h: old ? 'old' : 'new' }]
    case 'ms_skillCommon.json':
      return [{ skillID: skill.id, commonName: 'damage', commonValue: old ? '10' : '20' }]
  }
})
const read = async () => [
  { active: true, displayName: '나이트워커', advancements: [{ jobId: '1412', stage: 4 as const }] }
]

describe('comparison context', () => {
  it('resolves official classes, newest names, deletion names and missing IDs', async () => {
    const index = await buildContext(load, read, 'compare')
    expect(index.label(job)).toBe('나이트워커 · 4차')
    expect(index.label(skill)).toBe('쉐도우 스티치 · 나이트워커')
    expect(index.label({ ...skill, deleted: true })).toBe('이전 스킬 · 나이트워커')
    expect(index.label({ ...job, id: '1' })).toBe('신규 · 미분류')
    expect(index.label({ ...job, id: '1', deleted: true })).toBe('이전 · 미분류')
    expect(index.label({ ...job, id: '2' })).toBe('삭제됨 · 미분류')
    expect(index.label({ ...job, id: '3' })).toBe('알 수 없는 jobID')
    expect(index.label({ ...skill, id: '3' })).toBe('알 수 없는 skillID')
    expect(index.jobDetail(job, []).advancements).toEqual([
      { stage: 4, jobId: '1412', name: '전직 이름' }
    ])
  })
  it('uses local names alone if DB fails and supports reverse order', async () => {
    const index = await buildContext(
      load,
      async () => {
        throw new Error('offline')
      },
      'base'
    )
    expect(index.label(job)).toBe('전직 이름')
    expect(index.label(skill)).toBe('이전 스킬 · 전직 이름')
  })
  it('loads details once and counts indirect changes once per record', async () => {
    load.mockClear()
    const index = await buildContext(load, read, 'compare')
    expect(load).toHaveBeenCalledTimes(4)
    expect(await index.skillDetail(skill)).toMatchObject({
      maxLevel: '30',
      jobLabel: '나이트워커 · 4차',
      h: 'new',
      common: [{ name: 'damage', base: '10', compare: '20' }]
    })
    expect((await index.skillDetail({ ...skill, deleted: true })).h).toBe('old')
    expect(load).toHaveBeenCalledTimes(8)
    const identity = { skillID: skill.id }
    expect(
      index
        .changeCounts({
          baseVersion: '1',
          compareVersion: '2',
          inputHash: '',
          filename: 'ms_skillCommon.json',
          add: [identity],
          delete: [identity],
          modify: [{ identity, fields: [] }]
        })
        .get(job.id)
    ).toBe(3)
  })
})
