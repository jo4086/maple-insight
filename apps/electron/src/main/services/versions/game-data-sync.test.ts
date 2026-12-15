import { expect, it, vi } from 'vitest'

import { comparePreviousJobs, registerSavedGameData } from './game-data-sync'

const data = {
  version: '1.2.13',
  environment: 'production' as const,
  dir: 'saved/json',
  releasedOn: null
}
const current = [
  { jobId: '001', jobName: '새 이름' },
  { jobId: '2', jobName: '새 직업' }
]
function fake() {
  return {
    start: vi.fn(async () => {}),
    complete: vi.fn(async (_version: string) => {}),
    fail: vi.fn(async () => {}),
    seedGameData: vi.fn(async () => {}),
    findGameJobsByVersion: vi.fn(async (_version: string) => current.slice(0, 0)),
    findGameDataVersions: vi.fn(async () => [])
  }
}

it('skips all writes for existing game jobs', async () => {
  const source = fake()
  source.findGameJobsByVersion.mockResolvedValue(current)
  expect(await registerSavedGameData(data, source)).toEqual({ status: 'skipped' })
  expect(source.start).not.toHaveBeenCalled()
  expect(source.seedGameData).not.toHaveBeenCalled()
})
it('retries from the same saved JSON and never re-seeds after success', async () => {
  const source = fake()
  source.seedGameData
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(async () => {
      source.findGameJobsByVersion.mockResolvedValue(current)
    })
  await expect(registerSavedGameData(data, source)).rejects.toThrow('offline')
  expect(source.fail).toHaveBeenCalledWith(data.version)
  expect(source.complete).not.toHaveBeenCalled()
  expect(await registerSavedGameData(data, source)).toEqual({ status: 'registered', changes: null })
  expect(source.seedGameData).toHaveBeenLastCalledWith({ version: data.version, dir: data.dir })
  expect(source.complete).toHaveBeenCalledExactlyOnceWith(data.version)
  expect(await registerSavedGameData(data, source)).toEqual({ status: 'skipped' })
  expect(source.seedGameData).toHaveBeenCalledTimes(2)
})
it('keeps successful registration when history lookup fails', async () => {
  const source = fake()
  source.findGameDataVersions.mockRejectedValue(new Error('offline'))
  expect(await registerSavedGameData(data, source)).toMatchObject({
    status: 'registered',
    comparisonFailed: true
  })
  expect(source.fail).not.toHaveBeenCalled()
})
it('uses the nearest lower nonempty version in the same environment and preserves exact IDs', async () => {
  const history = {
    findGameDataVersions: async () =>
      [9, 14, 11, 10, 13, 12].map((n) => ({
        version: '1.2.' + n,
        status: 'ready',
        environment: n === 12 ? 'test' : 'production'
      })),
    findGameJobsByVersion: vi.fn(async (v: string) =>
      v === '1.2.11'
        ? []
        : [
            { jobId: '001', jobName: '옛 이름' },
            { jobId: '1', jobName: '삭제' }
          ]
    )
  }
  expect(await comparePreviousJobs(history, data.version, data.environment, current)).toEqual({
    previousVersion: '1.2.10',
    added: ['2'],
    removed: ['1'],
    renamed: [{ jobId: '001', oldName: '옛 이름', jobName: '새 이름' }]
  })
  expect(history.findGameJobsByVersion.mock.calls).toEqual([['1.2.11'], ['1.2.10']])
})
