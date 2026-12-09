import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PromoteJobsRequest } from '../../shared/job-catalog'
import { promoteJobs } from '../services/jobs/job-catalog'
import { listTaxonomyJobGroups } from '../services/jobs/job-data'

import { registerJobCatalogHandlers } from './job-catalog'
import type { MainIpcContext } from './register'

vi.mock('../services/jobs/job-catalog', () => ({
  promoteJobs: vi.fn(),
  demoteClass: vi.fn(),
  readJobCatalog: vi.fn(),
  setJobsHidden: vi.fn()
}))

vi.mock('../services/jobs/job-data', () => ({
  listTaxonomyJobGroups: vi.fn()
}))

const request: PromoteJobsRequest = {
  displayName: '레테',
  affiliation: '',
  classGroup: '',
  stages: [{ jobId: '19112', stage: 4 }]
}

const handle = vi.fn<MainIpcContext['ipcMain']['handle']>()

function invokePromote(version: unknown, input: unknown): Promise<unknown> {
  const handler = handle.mock.calls.find(([channel]) => channel === 'job-catalog:promote')?.[1]
  if (!handler) throw new Error('Missing promote handler')
  return handler({} as Parameters<typeof handler>[0], version, input)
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
      invokePromote('1.2.419', {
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
    const catalog = { schemaVersion: 1 as const, hiddenJobIds: [], promotedClasses: [] }
    vi.mocked(listTaxonomyJobGroups).mockResolvedValue([])
    vi.mocked(promoteJobs).mockResolvedValue(catalog)
    await expect(invokePromote('1.2.418', request)).resolves.toBe(catalog)
    expect(promoteJobs).toHaveBeenCalledWith('/mock/root', request)
  })
})
