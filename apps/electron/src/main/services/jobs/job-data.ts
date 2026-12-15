import { createHash } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

import { classifyJobId } from '@maple/data-core'

import { isJobClassKey, jobCatalogEntry } from '../../../shared/job-catalog'
import {
  formatJobStats,
  migrateClassGroups,
  parseJobStats,
  type JobDataSnapshot,
  type JobDraft,
  type JobMetadataFields,
  type JobDraftRecoveryPreview,
  type JobSummary,
  type SaveJobDraftRequest,
  type WeaponTypeOption
} from '../../../shared/job-data'
import { isStoredTaxonomyKey, taxonomyOptions } from '../../../shared/job-taxonomy-options'
import {
  assertString,
  assertStringArray,
  pendingWeaponOption,
  validateNewWeaponType,
  weaponClassGroups,
  weaponIdentity
} from '../../../shared/job-weapons'
import { comparePreviousJobs, type JobHistory } from '../versions/game-data-sync'
import {
  readCurrentJobMetadataForMigration,
  openOrCreateEditWorkbench,
  readJobMetadataRecords,
  saveRecoveredJobMetadataFirstRevision,
  type JobMetadataAfter,
  type JobMetadataRecord
} from '../workbench/edit-workbench'

import { databaseJobGroups, databaseJobMetadata } from './database-job-groups'
import {
  changeJobClassKey,
  readJobCatalog,
  readPendingFields,
  serializeCatalogOperation,
  setPendingJobEdit,
  updateCatalog
} from './job-catalog'
import {
  changedJobFields,
  metadataInput,
  normalizedMetadata,
  promotedJobMetadata
} from './job-db-fields'
import { jobClassRepository, type JobClassRepository } from './job-db-repository'
import { groupPackageJobs, packageJobs } from './package-job-groups'

export type DatabaseWeaponType = {
  id: bigint
  category: string
  part: string
  normalizedPart: string
  classGroupKeys: string[]
  allowedJobIds?: string[]
  handType: string | null
  weaponConstant: { toString(): string } | null
}

export type JobDataRepository = {
  findGameDataVersions?: JobHistory['findGameDataVersions']
  findGameJobsByVersion(version: string): Promise<JobSummary[]>
  findGlobalWeaponTypes(): Promise<DatabaseWeaponType[]>
}

export type JobDataOptions = {
  dataRoot: string
  environment: 'test' | 'production' | 'copy'
  version: string
  repository?: JobDataRepository
  classRepository?: JobClassRepository
}

export type CopySelectedJobDraftRecoveryRequest = {
  version: string
  recoveryId: string
  sourceSha256: string
  jobId: string
}

const draftMutations = new Map<string, Promise<void>>()
const DRAFT_FIELDS = [
  'jobId',
  'jobName',
  'englishName',
  'classGroup',
  'affiliation',
  'mainStat',
  'subStat',
  'primaryWeapons',
  'secondaryWeapons',
  'newWeaponTypes',
  'revision'
] as const
const OPTIONAL_DRAFT_FIELDS = [
  'advancementJobIds',
  'race',
  'pendingDbEdit',
  'classKey',
  'displayName'
] as const
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasExactFields(value: Record<string, unknown>, fields: readonly string[]): boolean {
  const keys = Object.keys(value)
  return keys.length === fields.length && keys.every((key) => fields.includes(key))
}

function hasDraftFields(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value)
  return (
    DRAFT_FIELDS.every((field) => keys.includes(field)) &&
    keys.every((key) =>
      ([...DRAFT_FIELDS, ...OPTIONAL_DRAFT_FIELDS] as readonly string[]).includes(key)
    )
  )
}

function isVersion(value: string): boolean {
  return /^\d+\.\d+\.\d+$/.test(value)
}

function assertContext(options: JobDataOptions): void {
  if (typeof options.dataRoot !== 'string' || options.dataRoot.trim().length === 0)
    throw new Error('Invalid job data root')
  if (!isVersion(options.version)) throw new Error('Invalid job data version')
  if (!['test', 'production', 'copy'].includes(options.environment))
    throw new Error('Invalid job data environment')
}

function isWithin(root: string, path: string): boolean {
  const child = relative(root, path)
  return child === '' || (!child.startsWith(`..${sep}`) && child !== '..' && !isAbsolute(child))
}

async function assertNoSymlinks(root: string, path: string, allowMissing: boolean): Promise<void> {
  const absoluteRoot = resolve(root)
  const absolutePath = resolve(path)
  if (!isWithin(absoluteRoot, absolutePath)) throw new Error('Managed data path escapes root')

  const ancestors: string[] = []
  for (let current = absoluteRoot; ; current = dirname(current)) {
    ancestors.push(current)
    if (current === dirname(current)) break
  }
  const parts = relative(absoluteRoot, absolutePath).split(sep).filter(Boolean)
  let current = absoluteRoot
  for (const pathPart of [
    ...ancestors.reverse(),
    ...parts.map((part) => (current = join(current, part)))
  ]) {
    try {
      if ((await lstat(pathPart)).isSymbolicLink())
        throw new Error(`Symbolic links are not allowed: ${pathPart}`)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT' && allowMissing) return
      throw error
    }
  }
}

// Recovery snapshots have no publish manifest and are not Phase 4 edit workbenches.
function recoveryRoot(options: JobDataOptions): string {
  return join(
    resolve(options.dataRoot),
    '.job-draft-recovery',
    options.environment,
    options.version
  )
}

function recoveryLocatorPath(options: JobDataOptions): string {
  return join(recoveryRoot(options), 'current.json')
}

function recoveryDraftPath(options: JobDataOptions, recoveryId: string): string {
  return join(recoveryRoot(options), recoveryId, 'drafts.json')
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SHA256_PATTERN = /^[a-f0-9]{64}$/
const JOB_ID_PATTERN = /^\d{1,5}$/

async function readRecoveryId(options: JobDataOptions): Promise<string | null> {
  const path = recoveryLocatorPath(options)
  await assertNoSymlinks(options.dataRoot, path, true)
  try {
    const source = await readFile(path, 'utf8')
    await assertNoSymlinks(options.dataRoot, path, false)
    const parsed: unknown = JSON.parse(source)
    if (
      !isObject(parsed) ||
      !hasExactFields(parsed, ['recoveryId']) ||
      typeof parsed.recoveryId !== 'string' ||
      !UUID_PATTERN.test(parsed.recoveryId)
    )
      throw new Error('Invalid job draft recovery locator')
    return parsed.recoveryId
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    if (error instanceof SyntaxError)
      throw new Error('Job draft recovery locator contains invalid JSON')
    throw error
  }
}

type ReadDraftsResult = { drafts: unknown[]; sourceBytes: Buffer | null }

async function readDrafts(dataRoot: string, path: string): Promise<ReadDraftsResult> {
  await assertNoSymlinks(dataRoot, path, true)
  try {
    const sourceBytes = await readFile(path)
    await assertNoSymlinks(dataRoot, path, false)
    const parsed: unknown = JSON.parse(sourceBytes.toString('utf8'))
    if (!Array.isArray(parsed)) throw new Error('Job draft file must contain an array')
    return { drafts: parsed, sourceBytes }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { drafts: [], sourceBytes: null }
    if (error instanceof SyntaxError) throw new Error('Job draft file contains invalid JSON')
    throw error
  }
}

function validateAdvancementJobIds(value: unknown): string[] {
  const jobIds = assertStringArray(value, 'advancementJobIds', 20)
  for (const jobId of jobIds) {
    if (!/^\d{1,5}$/.test(jobId)) throw new Error('Advancement job IDs must contain 1 to 5 digits')
    const classification = classifyJobId(jobId)
    if (
      classification.kind === 'system' ||
      classification.kind === 'dummy' ||
      classification.kind === 'skillGroup' ||
      classification.kind === 'invalid'
    )
      throw new Error(`Invalid advancement job ID: ${jobId}`)
  }
  return jobIds
}

function validateDraft(
  value: unknown,
  catalog: WeaponTypeOption[],
  options: { allowCatalogCandidateConflict?: boolean; validateStats?: boolean } = {}
): JobDraft {
  if (!isObject(value) || !hasDraftFields(value)) throw new Error('Invalid job draft fields')
  if (Object.hasOwn(value, 'race') && value.race !== '' && !isStoredTaxonomyKey(value.race))
    throw new Error('Invalid job draft field: race')
  const jobId = assertString(value.jobId, 'jobId', 20, true)
  if (!/^\d+$/.test(jobId)) throw new Error('Job ID must be numeric')
  if (Number(jobId) >= 800000) throw new Error('System job drafts are excluded')
  if (!/^\d{1,5}$/.test(jobId)) throw new Error('Job ID must contain 1 to 5 digits')
  if (!Number.isSafeInteger(value.revision) || (value.revision as number) < 0)
    throw new Error('Invalid job draft revision')

  if (!Array.isArray(value.newWeaponTypes) || value.newWeaponTypes.length > 20)
    throw new Error('Invalid job draft field: newWeaponTypes')
  const newWeaponTypes = value.newWeaponTypes.map((candidate) => validateNewWeaponType(candidate))
  const keys = newWeaponTypes.map(({ key }) => key)
  const identities = newWeaponTypes.map(({ category, part }) => weaponIdentity(category, part))
  if (new Set(keys).size !== keys.length || new Set(identities).size !== identities.length)
    throw new Error('New weapon types must be unique')

  const catalogKeys = new Set(catalog.map(({ key }) => key))
  const catalogIdentities = new Set(
    catalog.map(({ category, part }) => weaponIdentity(category, part))
  )
  if (
    !options.allowCatalogCandidateConflict &&
    (keys.some((key) => catalogKeys.has(key)) ||
      identities.some((item) => catalogIdentities.has(item)))
  )
    throw new Error('New weapon type conflicts with the global catalog')

  const primaryWeapons = assertStringArray(value.primaryWeapons, 'primaryWeapons')
  const secondaryWeapons = assertStringArray(value.secondaryWeapons, 'secondaryWeapons')
  const primaryKeys = new Set([
    ...catalog.filter(({ category }) => category === 'weapon').map(({ key }) => key),
    ...newWeaponTypes.filter(({ category }) => category === 'weapon').map(({ key }) => key)
  ])
  const secondaryKeys = new Set([
    ...catalog.filter(({ category }) => category === 'subWeapon').map(({ key }) => key),
    ...newWeaponTypes.filter(({ category }) => category === 'subWeapon').map(({ key }) => key)
  ])
  if (primaryWeapons.some((key) => !primaryKeys.has(key)))
    throw new Error('Primary weapons must reference weapon category keys')
  if (secondaryWeapons.some((key) => !secondaryKeys.has(key)))
    throw new Error('Secondary weapons must reference subWeapon category keys')

  const mainStat = assertString(value.mainStat, 'mainStat', 40)
  const subStat = assertString(value.subStat, 'subStat', 40)
  const parsedMainStat = options.validateStats ? parseJobStats(mainStat) : undefined
  const parsedSubStat = options.validateStats ? parseJobStats(subStat) : undefined
  if (parsedMainStat === null) throw new Error('Invalid job draft field: mainStat')
  if (parsedSubStat === null) throw new Error('Invalid job draft field: subStat')

  return {
    jobId,
    jobName: assertString(value.jobName, 'jobName', 100, true),
    ...(Object.hasOwn(value, 'classKey')
      ? { classKey: assertString(value.classKey, 'classKey', 255, true) }
      : {}),
    ...(Object.hasOwn(value, 'displayName')
      ? { displayName: assertString(value.displayName, 'displayName', 100, true) }
      : {}),
    englishName: assertString(value.englishName, 'englishName', 100),
    classGroup: assertStringArray(
      typeof value.classGroup === 'string'
        ? migrateClassGroups(value.classGroup)
        : value.classGroup,
      'classGroup',
      5
    ),
    affiliation: assertString(value.affiliation, 'affiliation', 100),
    ...(typeof value.race === 'string' ? { race: value.race } : {}),
    mainStat: parsedMainStat === undefined ? mainStat : formatJobStats(parsedMainStat),
    subStat: parsedSubStat === undefined ? subStat : formatJobStats(parsedSubStat),
    primaryWeapons,
    secondaryWeapons,
    newWeaponTypes,
    ...('advancementJobIds' in value
      ? { advancementJobIds: validateAdvancementJobIds(value.advancementJobIds) }
      : {}),
    revision: value.revision as number
  }
}

function mapWeaponTypes(rows: DatabaseWeaponType[]): WeaponTypeOption[] {
  return rows.map((row) => {
    if (row.category !== 'weapon' && row.category !== 'subWeapon')
      throw new Error(`Unsupported weapon type category: ${row.category}`)
    return {
      key: row.id.toString(),
      category: row.category,
      part: row.part,
      classGroupKeys: row.classGroupKeys,
      ...(row.allowedJobIds?.length ? { allowedJobIds: row.allowedJobIds } : {}),
      handType: row.handType,
      weaponConstant: row.weaponConstant?.toString() ?? null
    }
  })
}

async function repository(options: Pick<JobDataOptions, 'repository'>): Promise<JobDataRepository> {
  if (options.repository) return options.repository
  const [data, admin] = await Promise.all([import('@maple/db'), import('@maple/db/admin')])
  return {
    findGameJobsByVersion: data.findGameJobsByVersion,
    findGameDataVersions: admin.findGameDataVersions,
    findGlobalWeaponTypes: admin.listJobClassWeaponOptions
  }
}

export async function listDatabaseWeaponTypes(): Promise<WeaponTypeOption[]> {
  const source = await import('@maple/db/admin')
  return mapWeaponTypes(await source.listJobClassWeaponOptions())
}

async function loadJobs(
  options: Pick<JobDataOptions, 'version'>,
  source: JobDataRepository
): Promise<JobSummary[]> {
  const jobs = await source.findGameJobsByVersion(options.version)
  return jobs.filter(({ jobId }) => /^\d{1,5}$/.test(jobId) && Number(jobId) < 800000)
}

async function loadData(options: Omit<JobDataOptions, 'environment'>): Promise<{
  jobs: JobSummary[]
  weaponTypes: WeaponTypeOption[]
}> {
  const source = await repository(options)
  const [jobs, weaponRows] = await Promise.all([
    loadJobs(options, source),
    source.findGlobalWeaponTypes()
  ])
  return {
    jobs,
    weaponTypes: mapWeaponTypes(weaponRows)
  }
}

function workbenchOptions(options: JobDataOptions) {
  return {
    dataRoot: options.dataRoot,
    environment: options.environment,
    version: options.version,
    creatorLocalId: localCreatorId()
  }
}

function metadataDraft(
  job: JobSummary,
  fields: JobMetadataFields,
  revision: number,
  pendingDbEdit: boolean
): JobDraft {
  return { ...job, ...fields, revision, pendingDbEdit, newWeaponTypes: [] }
}

async function migrateWorkbenchEdits(
  options: JobDataOptions,
  database: Awaited<ReturnType<typeof readJobClassDatabase>>,
  jobs: JobSummary[]
) {
  const skipped = new Set<string>()
  const workbench = await readCurrentJobMetadataForMigration(workbenchOptions(options))
  if (!workbench?.records.some((record) => record.reviewStatus === 'pending'))
    return { catalog: await readJobCatalog(options.dataRoot), skipped: [] }

  const catalog = await updateCatalog(options.dataRoot, (original) => {
    let next = original
    const handled = new Map(original.migratedJobRecords.map((entry) => [entry.id, entry]))
    const { jobGroups } = databaseJobGroups(
      jobs,
      database,
      { ...original, pendingDeactivations: [] },
      () => []
    )
    for (const record of workbench.records) {
      const id = `${workbench.changeSetId}:${record.recordId}:${record.revision}`
      if (record.reviewStatus !== 'pending') continue
      const previous = handled.get(id)
      if (previous) {
        if (previous.skippedClassName) skipped.add(previous.skippedClassName)
        continue
      }
      const matches = jobGroups.filter(
        ({ representativeJobId }) => representativeJobId === record.rawIdentity.jobID
      )
      // Legacy records identify a jobID only. Leave ambiguous or unmapped records intact.
      if (matches.length !== 1) continue
      const { classKey, representativeName } = matches[0]
      const promoted = next.promotedClasses.find((item) => item.classKey === classKey)
      const row = database?.classes.find(({ key }) => key === classKey)
      if (jobCatalogEntry(next.pendingEdits, classKey) || promoted?.pendingFields) {
        skipped.add(representativeName)
        handled.set(id, { id, skippedClassName: representativeName })
        continue
      }
      const before = promoted
        ? promotedJobMetadata(promoted)
        : row && database && databaseJobMetadata(row, database)
      if (!before) continue
      const after = normalizedMetadata(record, before.race, before.displayName)
      after.affiliation =
        database?.affiliations.find(({ key }) => key === after.affiliation)?.label ??
        after.affiliation
      const fields = changedJobFields(before, after)
      if (Object.keys(fields).length)
        next = setPendingJobEdit(next, classKey, {
          expectedRevision: row?.revision ?? 0,
          fields: readPendingFields(fields)
        })
      handled.set(id, { id })
    }
    return handled.size === original.migratedJobRecords.length
      ? original
      : { ...next, migratedJobRecords: [...handled.values()] }
  })
  return { catalog, skipped: [...skipped] }
}

export async function listTaxonomyJobGroups(options: JobDataOptions) {
  assertContext(options)
  return groupPackageJobs(await loadJobs(options, await repository(options)))
}

export function readJobClassDatabase(
  options: Pick<JobDataOptions, 'classRepository' | 'repository'> = {}
) {
  // A fake game-data repository must never implicitly connect to the real DB.
  const source = options.classRepository ?? (options.repository ? undefined : jobClassRepository)
  return source?.read().catch(() => null) ?? Promise.resolve(null)
}

export async function listJobData(options: JobDataOptions): Promise<JobDataSnapshot> {
  assertContext(options)
  const source = await repository(options)
  const [versionJobs, weaponTypes, metadata] = await Promise.all([
    source.findGameJobsByVersion(options.version).catch(() => null),
    source
      .findGlobalWeaponTypes()
      .then(mapWeaponTypes)
      .catch(() => []),
    readJobClassDatabase(options)
  ])
  const jobs = versionJobs?.filter(({ jobId }) => /^\d{1,5}$/.test(jobId)) ?? packageJobs()
  let comparisonFailed = false
  const jobChanges =
    versionJobs?.length && source.findGameDataVersions
      ? await comparePreviousJobs(
          {
            findGameDataVersions: source.findGameDataVersions,
            findGameJobsByVersion: (v) => source.findGameJobsByVersion(v)
          },
          options.version,
          options.environment,
          versionJobs
        ).catch(() => {
          comparisonFailed = true
          return null
        })
      : null
  const database = versionJobs ? metadata : null
  const { catalog, skipped } = versionJobs
    ? await migrateWorkbenchEdits(options, database, jobs)
    : { catalog: await readJobCatalog(options.dataRoot), skipped: [] }
  const groups = databaseJobGroups(jobs, database, catalog, () => groupPackageJobs(jobs))
  const snapshot = {
    jobs,
    jobChanges,
    comparisonFailed,
    missingGameData: versionJobs?.length === 0,
    ...groups,
    ...(database
      ? {
          taxonomy: { affiliation: database.affiliations, race: database.races }
        }
      : {}),
    weaponTypes: [...weaponTypes, ...catalog.pendingWeaponTypes.map(pendingWeaponOption)]
  }
  const jobsById = new Map(jobs.map((job) => [job.jobId, job]))
  const drafts = groups.jobGroups.flatMap((group) => {
    const job = jobsById.get(group.representativeJobId)
    const promoted = catalog.promotedClasses.find(({ classKey }) => classKey === group.classKey)
    const edit = jobCatalogEntry(catalog.pendingEdits, group.classKey)
    const fields = promoted?.pendingFields ?? edit?.fields
    const before = promoted ? promotedJobMetadata(promoted) : group.databaseMetadata
    if (!job || !fields || !before) return []
    return [
      {
        ...metadataDraft(job, { ...before, ...fields }, edit?.expectedRevision ?? 0, !promoted),
        classKey: group.pendingClassKey ?? group.classKey
      }
    ]
  })
  return { ...snapshot, drafts, skippedWorkbenchEdits: skipped }
}

export async function previewJobDraftRecovery(
  options: JobDataOptions
): Promise<JobDraftRecoveryPreview> {
  assertContext(options)
  const recoveryId = await readRecoveryId(options)
  if (recoveryId === null) return { recoveryId: null, sourceSha256: null, drafts: [] }

  const path = recoveryDraftPath(options, recoveryId)
  const source = await readDrafts(options.dataRoot, path)
  if (source.sourceBytes === null) throw new Error('Job draft recovery source is missing')

  const { weaponTypes } = await loadData(options)
  const drafts = source.drafts.map((draft) =>
    validateDraft(draft, weaponTypes, {
      allowCatalogCandidateConflict: true,
      validateStats: true
    })
  )
  const jobIds = new Set<string>()
  for (const draft of drafts) {
    if (jobIds.has(draft.jobId)) throw new Error(`Duplicate job draft ID: ${draft.jobId}`)
    jobIds.add(draft.jobId)
  }
  const unchangedRecoveryId = await readRecoveryId(options)
  const unchangedSource = await readDrafts(options.dataRoot, path)
  if (
    unchangedRecoveryId !== recoveryId ||
    unchangedSource.sourceBytes === null ||
    !source.sourceBytes.equals(unchangedSource.sourceBytes)
  )
    throw new Error('Job draft recovery source changed while reading')

  return {
    recoveryId,
    sourceSha256: createHash('sha256').update(source.sourceBytes).digest('hex'),
    drafts: drafts
      .map((draft) => {
        const selectedKeys = new Set([...draft.primaryWeapons, ...draft.secondaryWeapons])
        const blockingNewWeaponTypeKeys = draft.newWeaponTypes
          .map(({ key }) => key)
          .filter((key) => selectedKeys.has(key))
        return {
          jobId: draft.jobId,
          jobName: draft.jobName,
          revision: draft.revision,
          proposedAfter: { ...metadataAfter(draft), classGroup: draft.classGroup },
          excluded: {
            jobName: draft.jobName,
            newWeaponTypes: draft.newWeaponTypes,
            advancementJobIds: {
              present: draft.advancementJobIds !== undefined,
              value: draft.advancementJobIds ?? null
            }
          },
          blockedForCopy: blockingNewWeaponTypeKeys.length > 0,
          blockingNewWeaponTypeKeys
        }
      })
      .sort((left, right) => left.jobId.localeCompare(right.jobId))
  }
}

function assertCopySelectedJobDraftRecoveryRequest(
  options: JobDataOptions,
  request: unknown
): asserts request is CopySelectedJobDraftRecoveryRequest {
  if (
    !isObject(request) ||
    !hasExactFields(request, ['version', 'recoveryId', 'sourceSha256', 'jobId'])
  )
    throw new Error('Invalid copy job draft recovery request')
  if (typeof request.version !== 'string' || !isVersion(request.version))
    throw new Error('Invalid copy job draft recovery version')
  if (request.version !== options.version) throw new Error('Job draft recovery version mismatch')
  if (typeof request.recoveryId !== 'string' || !UUID_PATTERN.test(request.recoveryId))
    throw new Error('Invalid copy job draft recovery recoveryId')
  if (typeof request.sourceSha256 !== 'string' || !SHA256_PATTERN.test(request.sourceSha256))
    throw new Error('Invalid copy job draft recovery sourceSha256')
  if (typeof request.jobId !== 'string' || !JOB_ID_PATTERN.test(request.jobId))
    throw new Error('Invalid copy job draft recovery jobId')
}

function recoverySourceMatchesRequest(
  record: JobMetadataRecord,
  options: JobDataOptions,
  request: CopySelectedJobDraftRecoveryRequest
): boolean {
  const source = record.recoveryCopy?.source
  return (
    source !== undefined &&
    source.environment === options.environment &&
    source.version === request.version &&
    source.recoveryId === request.recoveryId &&
    source.sourceSha256 === request.sourceSha256 &&
    source.jobId === request.jobId
  )
}

function localCreatorId(): string {
  return process.platform === 'linux' && typeof process.getuid === 'function'
    ? `uid:${process.getuid()}`
    : 'local-operator'
}

export function copySelectedJobDraftRecovery(
  options: JobDataOptions,
  request: CopySelectedJobDraftRecoveryRequest
) {
  return serializeCatalogOperation(() => persistRecoveredJobDraft(options, request))
}

async function persistRecoveredJobDraft(
  options: JobDataOptions,
  request: CopySelectedJobDraftRecoveryRequest
): Promise<{ record: JobMetadataRecord; changeSetId: string }> {
  assertContext(options)
  assertCopySelectedJobDraftRecoveryRequest(options, request)

  // This in-process lock does not prevent recovery edits by another process.
  return serializeDraftMutation(recoveryLocatorPath(options), async () => {
    const workbenchOptions = {
      dataRoot: options.dataRoot,
      environment: options.environment,
      version: options.version,
      creatorLocalId: localCreatorId()
    }
    const workbench = await openOrCreateEditWorkbench(workbenchOptions)
    const target = {
      ...workbenchOptions,
      changeSetId: workbench.manifest.changeSetId,
      jobID: request.jobId
    }
    const existing = await readJobMetadataRecords(target)
    if (existing.history.length > 0) {
      const first = existing.history[0]
      if (!recoverySourceMatchesRequest(first, options, request))
        throw new Error('Job draft recovery target already exists')
      return { record: first, changeSetId: workbench.manifest.changeSetId }
    }

    const { jobs } = await loadData(options)
    if (!jobs.some(({ jobId }) => jobId === request.jobId))
      throw new Error('Selected job draft recovery must reference an existing DB job')

    const preview = await previewJobDraftRecovery(options)
    if (preview.recoveryId !== request.recoveryId || preview.sourceSha256 !== request.sourceSha256)
      throw new Error('Job draft recovery source does not match request')
    const selected = preview.drafts.filter(({ jobId }) => jobId === request.jobId)
    if (selected.length !== 1) throw new Error('Selected job draft recovery was not found')
    if (selected[0].blockedForCopy)
      throw new Error('Selected job draft recovery references a new weapon type')

    const record = await saveRecoveredJobMetadataFirstRevision({
      ...target,
      expectedRevision: 0,
      after: selected[0].proposedAfter,
      provenance: {
        source: {
          environment: options.environment,
          version: options.version,
          recoveryId: request.recoveryId,
          sourceSha256: request.sourceSha256,
          jobId: selected[0].jobId,
          revision: selected[0].revision
        },
        excluded: selected[0].excluded,
        target: {
          validationWorkspaceManifestSha256: workbench.manifest.validationWorkspaceManifestSha256,
          rawInputSha256: workbench.manifest.rawInputSha256
        }
      },
      expectedValidationWorkspaceManifestSha256:
        workbench.manifest.validationWorkspaceManifestSha256,
      expectedRawInputSha256: workbench.manifest.rawInputSha256,
      INTERNAL_beforeFirstRevisionPublish: async () => {
        const current = await previewJobDraftRecovery(options)
        const currentSelected = current.drafts.filter(({ jobId }) => jobId === request.jobId)
        if (
          current.recoveryId !== request.recoveryId ||
          current.sourceSha256 !== request.sourceSha256 ||
          currentSelected.length !== 1 ||
          currentSelected[0].jobId !== selected[0].jobId ||
          currentSelected[0].revision !== selected[0].revision
        )
          throw new Error('Job draft recovery source changed before copy')
      }
    })
    return { record, changeSetId: workbench.manifest.changeSetId }
  })
}

async function serializeDraftMutation<T>(path: string, operation: () => Promise<T>): Promise<T> {
  const previous = draftMutations.get(path) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolvePromise) => {
    release = resolvePromise
  })
  const queued = previous.then(() => current)
  draftMutations.set(path, queued)
  await previous
  try {
    return await operation()
  } finally {
    release()
    if (draftMutations.get(path) === queued) draftMutations.delete(path)
  }
}

function metadataAfter(draft: JobDraft): JobMetadataAfter {
  const {
    englishName,
    classGroup,
    affiliation,
    race,
    mainStat,
    subStat,
    primaryWeapons,
    secondaryWeapons
  } = draft
  return {
    englishName,
    classGroup,
    affiliation,
    ...(race !== undefined ? { race } : {}),
    mainStat,
    subStat,
    primaryWeapons,
    secondaryWeapons
  }
}

export async function savePendingJobEdit(
  options: Omit<JobDataOptions, 'environment'>,
  request: SaveJobDraftRequest
): Promise<JobDraft> {
  if (
    !isVersion(options.version) ||
    !isObject(request) ||
    !hasExactFields(request, ['version', 'classKey', 'draft']) ||
    !isJobClassKey(request.classKey)
  )
    throw new Error('Invalid save job draft request')
  if (request.version !== options.version) throw new Error('Job draft version mismatch')

  let saved!: JobDraft
  await updateCatalog(options.dataRoot, async (catalog, moveDraftOnWrite) => {
    const [{ jobs, weaponTypes }, database] = await Promise.all([
      loadData(options),
      readJobClassDatabase(options)
    ])
    const pendingWeapons = catalog.pendingWeaponTypes
    const requested = validateDraft(
      request.draft,
      [...weaponTypes, ...pendingWeapons.map(pendingWeaponOption)],
      { validateStats: true }
    )
    const { classKey } = request
    const promoted = catalog.promotedClasses.find((item) => item.classKey === classKey)
    const row = database?.classes.find(({ key }) => key === classKey)
    if (
      (!promoted && (!row?.active || catalog.pendingDeactivations.includes(classKey))) ||
      (promoted && row) ||
      requested.revision !== (row?.revision ?? 0)
    )
      throw new Error('Stale job DB revision')
    const stages = promoted?.stages ?? [
      ...(row?.advancements ?? []),
      ...(catalog.pendingAttachments.find((item) => item.classKey === classKey)?.stages ?? [])
    ]
    const representative = stages.find(({ stage }) => stage === 4)?.jobId
    const job = jobs.find(({ jobId }) => jobId === requested.jobId && jobId === representative)
    if (!job) throw new Error('Job draft must reference a representative DB job in this version')
    if (requested.jobName !== job.jobName)
      throw new Error('Job name is immutable and must match the DB job')
    if (requested.newWeaponTypes.length || requested.advancementJobIds !== undefined)
      throw new Error('Only job metadata fields can be edited')
    const {
      englishName,
      classGroup,
      affiliation,
      race = '',
      mainStat,
      subStat,
      primaryWeapons,
      secondaryWeapons
    } = requested
    if (!englishName.trim() || !affiliation.trim() || !classGroup.length || !mainStat)
      throw new Error('영문명, 직업군, 소속, 주스탯을 입력해 주세요.')
    const before = promoted ? promotedJobMetadata(promoted) : databaseJobMetadata(row!, database!)
    const after = {
      displayName:
        requested.displayName?.trim() ??
        promoted?.pendingFields?.displayName ??
        jobCatalogEntry(catalog.pendingEdits, classKey)?.fields.displayName ??
        before.displayName,
      englishName: englishName.trim(),
      classGroup,
      affiliation: affiliation.trim(),
      race,
      mainStat,
      subStat,
      primaryWeapons,
      secondaryWeapons
    }
    const normalized = metadataInput(
      after,
      {
        affiliations: taxonomyOptions('affiliation', catalog, database?.affiliations),
        races: taxonomyOptions('race', catalog, database?.races)
      },
      new Map(pendingWeapons.map(({ key }) => [`pending:${key}`, key]))
    )
    after.classGroup = normalized.classGroupKeys.map(
      (key) => weaponClassGroups.find((group) => group.key === key)!.label
    )
    const fields = changedJobFields(before, after)
    const edit = Object.keys(fields).length
      ? { expectedRevision: requested.revision, fields }
      : undefined
    const nextKey =
      requested.classKey ?? jobCatalogEntry(catalog.pendingKeyChanges, classKey) ?? classKey
    const edited = setPendingJobEdit(catalog, classKey, edit)
    const next = changeJobClassKey(edited, database, classKey, nextKey)
    if (promoted && nextKey !== classKey) moveDraftOnWrite(classKey, nextKey)
    saved = {
      ...metadataDraft(job, after, requested.revision, Boolean(edit && !promoted)),
      classKey: nextKey
    }
    return next
  })
  return saved
}
