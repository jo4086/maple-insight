import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { JobCatalog, PromoteJobsRequest } from '../../shared/job-catalog'
import {
  addAffiliation,
  addPendingWeaponType,
  addRace,
  attachJobs,
  promoteJobs,
  readJobCatalog
} from '../services/jobs/job-catalog'
import { listDatabaseWeaponTypes, listTaxonomyJobGroups } from '../services/jobs/job-data'

import { registerJobCatalogHandlers } from './job-catalog'
import type { MainIpcContext } from './register'

vi.mock('../services/jobs/job-catalog', () => ({
  addAffiliation: vi.fn(),
  addRace: vi.fn(),
  attachJobs: vi.fn(),
  addPendingWeaponType: vi.fn(),
  promoteJobs: vi.fn(),
  demoteClass: vi.fn(),
  readJobCatalog: vi.fn(),
  setJobsHidden: vi.fn()
}))

vi.mock('../services/jobs/job-data', () => ({
  listDatabaseWeaponTypes: vi.fn(),
  listTaxonomyJobGroups: vi.fn()
}))

const request: PromoteJobsRequest = {
  displayName: '레테',
  affiliation: '',
  classGroup: '',
  stages: [{ jobId: '19112', stage: 4 }]
}

const handle = vi.fn<MainIpcContext['ipcMain']['handle']>()

function invoke(channelName: string, ...args: unknown[]): Promise<unknown> {
  const handler = handle.mock.calls.find(([channel]) => channel === channelName)?.[1]
  if (!handler) throw new Error(`Missing handler: ${channelName}`)
  return handler({} as Parameters<typeof handler>[0], ...args)
}

beforeEach(() => {
  vi.resetAllMocks()
  registerJobCatalogHandlers({
    ipcMain: { handle } as unknown as MainIpcContext['ipcMain'],
    resolveManagedDataRoot: () => '/mock/root',
    resolveValidationEnvironment: async (version) => (version === '1.2.419' ? 'production' : 'test')
  })
})

describe('job catalog promote IPC', () => {
  it('rejects a job linked to taxonomy in the requested version before writing', async () => {
    vi.mocked(listTaxonomyJobGroups).mockResolvedValue([
      {
        source: 'taxonomy',
        classKey: 'hero',
        representativeJobId: '112',
        representativeName: '히어로',
        advancements: [{ jobId: '100', jobName: '검사', stage: 1, requiresReview: false }]
      }
    ])
    await expect(
      invoke('job-catalog:promote', '1.2.419', {
        ...request,
        stages: [...request.stages, { jobId: '100', stage: 1 }]
      })
    ).rejects.toThrow('already-classified')
    expect(listTaxonomyJobGroups).toHaveBeenCalledWith({
      dataRoot: '/mock/root',
      version: '1.2.419',
      environment: 'production'
    })
    expect(promoteJobs).not.toHaveBeenCalled()
  })

  it('returns the updated catalog after a valid promotion', async () => {
    const catalog = {
      schemaVersion: 3 as const,
      pendingWeaponTypes: [],
      hiddenJobIds: [],
      promotedClasses: [],
      customAffiliations: [],
      customRaces: []
    }
    vi.mocked(listTaxonomyJobGroups).mockResolvedValue([])
    vi.mocked(promoteJobs).mockResolvedValue(catalog)
    await expect(invoke('job-catalog:promote', '1.2.418', request)).resolves.toBe(catalog)
    expect(promoteJobs).toHaveBeenCalledWith('/mock/root', request)
  })
})

it.each([
  ['job-catalog:add-affiliation', addAffiliation],
  ['job-catalog:add-race', addRace]
] as const)('routes %s to the managed catalog', (channel, add) => {
  const handler = handle.mock.calls.find(([name]) => channel === name)?.[1]
  if (!handler) throw new Error('Missing taxonomy handler')
  const option = { key: 'test', label: '테스트' }
  handler({} as Parameters<typeof handler>[0], option)
  expect(add).toHaveBeenCalledWith('/mock/root', option)
})

describe('job catalog attach IPC', () => {
  const input = { classKey: 'app-example', stages: [{ jobId: '19113', stage: 6 }] }
  const catalog: JobCatalog = {
    schemaVersion: 3,
    customAffiliations: [],
    customRaces: [],
    pendingWeaponTypes: [],
    hiddenJobIds: [],
    promotedClasses: [
      { ...request, classKey: input.classKey, race: '', createdAt: '2026-12-10T00:00:00.000Z' }
    ]
  }

  it('uses the shared taxonomy guard', async () => {
    vi.mocked(readJobCatalog).mockResolvedValue(catalog)
    vi.mocked(listTaxonomyJobGroups).mockResolvedValue([
      {
        source: 'taxonomy',
        classKey: 'hero',
        representativeJobId: '112',
        representativeName: '히어로',
        advancements: [{ jobId: '19113', stage: 6, jobName: '히어로', requiresReview: false }]
      }
    ])
    await expect(invoke('job-catalog:attach', '1.2.418', input)).rejects.toThrow(
      'already-classified'
    )
    expect(attachJobs).not.toHaveBeenCalled()
  })

  it('forwards a valid attachment to the managed catalog', async () => {
    vi.mocked(readJobCatalog).mockResolvedValue(catalog)
    vi.mocked(listTaxonomyJobGroups).mockResolvedValue([])
    vi.mocked(attachJobs).mockResolvedValue(catalog)
    await expect(invoke('job-catalog:attach', '1.2.418', input)).resolves.toBe(catalog)
    expect(attachJobs).toHaveBeenCalledWith('/mock/root', input)
  })
})

it('checks the database catalog when registering a pending weapon', async () => {
  const input = { key: 'pending-weapon' }
  const databaseWeapons = [
    {
      key: '12',
      category: 'subWeapon' as const,
      part: '방패',
      classGroupKeys: [],
      handType: null,
      weaponConstant: null
    }
  ]
  vi.mocked(listDatabaseWeaponTypes).mockResolvedValue(databaseWeapons)
  await invoke('job-catalog:add-pending-weapon-type', input)
  expect(addPendingWeaponType).toHaveBeenCalledWith('/mock/root', input, databaseWeapons)
})
