import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getAppPath: () => '/tmp' } }))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }))

const { applyTableExportLine } = await import('./client-skill-tables')

const initial = { phase: 'loading' as const, processedJobs: 0, totalJobs: 0, currentJobId: null }

describe('client skill table export progress', () => {
  it('follows the extractor output from loading to writing', () => {
    const total = applyTableExportLine(initial, 'TABLES_TOTAL jobs=341')
    expect(total).toEqual({ ...initial, phase: 'exporting', totalJobs: 341 })

    const job = applyTableExportLine(total!, 'TABLES_JOB index=12 jobID=1100 skills=40')
    expect(job).toMatchObject({ phase: 'exporting', processedJobs: 12, currentJobId: '1100' })

    const writing = applyTableExportLine(job!, 'TABLE name=ms_job rows=341')
    expect(writing).toMatchObject({ phase: 'writing', processedJobs: 12, currentJobId: null })
    expect(applyTableExportLine(writing!, 'TABLE name=ms_skill rows=11385')).toBeNull()
  })

  it('ignores unrelated lines', () => {
    expect(applyTableExportLine(initial, 'PACKS loaded=11')).toBeNull()
    expect(
      applyTableExportLine(initial, 'TABLES_SUMMARY jobs=341 skills=11385 levels=174364')
    ).toBeNull()
  })
})
