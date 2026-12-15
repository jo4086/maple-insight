import type { GameDataRegistration } from '../../../shared/data-import'
import type { JobChanges, JobSummary } from '../../../shared/job-data'

import {
  registerGameDataVersionImport,
  markGameDataVersionImportCompleted,
  markGameDataVersionImportFailed
} from './game-data-version-registration'

type Version = { version: string; environment: string; status: string }
export type JobHistory = {
  findGameJobsByVersion(version: string): Promise<JobSummary[]>
  findGameDataVersions(): Promise<Version[]>
}

export async function comparePreviousJobs(
  source: JobHistory,
  version: string,
  environment: string,
  jobs: JobSummary[]
): Promise<JobChanges | null> {
  const compare = new Intl.Collator('en', { numeric: true }).compare
  const candidates = (await source.findGameDataVersions())
    .filter(
      (row) =>
        row.environment === environment &&
        row.status !== 'deleted' &&
        row.status !== 'copying' &&
        compare(row.version, version) < 0
    )
    .sort((a, b) => compare(b.version, a.version))
  for (const row of candidates) {
    const previous = await source.findGameJobsByVersion(row.version)
    if (!previous.length) continue
    const before = new Map(previous.map((job) => [job.jobId, job.jobName]))
    const current = new Set(jobs.map((job) => job.jobId))
    return {
      previousVersion: row.version,
      added: jobs.filter((job) => !before.has(job.jobId)).map((job) => job.jobId),
      removed: previous.filter((job) => !current.has(job.jobId)).map((job) => job.jobId),
      renamed: jobs.flatMap(({ jobId, jobName }) => {
        const oldName = before.get(jobId)
        return oldName !== undefined && oldName !== jobName ? [{ jobId, oldName, jobName }] : []
      })
    }
  }
  return null
}

export type SavedGameData = {
  version: string
  environment: 'test' | 'production'
  releasedOn: string | null
  dir: string
}
type SyncRepository = JobHistory & {
  start: typeof registerGameDataVersionImport
  complete: typeof markGameDataVersionImportCompleted
  fail: typeof markGameDataVersionImportFailed
  seedGameData(options: { version: string; dir: string }): Promise<unknown>
}
async function repository(): Promise<SyncRepository> {
  const { findGameJobsByVersion } = await import('@maple/db')
  const { findGameDataVersions, seedGameData } = await import('@maple/db/admin')
  return {
    findGameJobsByVersion,
    findGameDataVersions,
    seedGameData,
    start: registerGameDataVersionImport,
    complete: markGameDataVersionImportCompleted,
    fail: markGameDataVersionImportFailed
  }
}

export async function registerSavedGameData(
  { version, environment, dir, releasedOn }: SavedGameData,
  injected?: SyncRepository
): Promise<GameDataRegistration> {
  const source = injected ?? (await repository())
  if ((await source.findGameJobsByVersion(version)).length) return { status: 'skipped' }
  await source.start({ version, releasedOn })
  try {
    await source.seedGameData({ version, dir })
    await source.complete(version)
  } catch (error) {
    await source.fail(version).catch(() => undefined)
    throw error
  }
  try {
    const jobs = await source.findGameJobsByVersion(version)
    const changes = await comparePreviousJobs(source, version, environment, jobs)
    return { status: 'registered', changes }
  } catch {
    return { status: 'registered', comparisonFailed: true, changes: null }
  }
}
