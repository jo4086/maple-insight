import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, rename, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

import { isCatalogJobId, isJobClassKey } from '../../../shared/job-catalog'
import type { JobDraft, NewWeaponType } from '../../../shared/job-data'
import {
  isJobDataVersion,
  type JobEditorDraft,
  type JobEditorDraftInput,
  type JobEditorDraftSummary
} from '../../../shared/job-editor-drafts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasFields(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = []
): boolean {
  return (
    required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key))
  )
}

const isString = (value: unknown): value is string => typeof value === 'string'
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && Array.from(value).every(isString)
const isNullableString = (value: unknown): boolean => value === null || isString(value)

function isWeapon(value: unknown): value is NewWeaponType {
  return (
    isRecord(value) &&
    hasFields(
      value,
      ['key', 'category', 'part', 'englishName', 'classGroupKeys', 'handType', 'weaponConstant'],
      ['attackSpeed', 'allowedJobIds']
    ) &&
    isString(value.key) &&
    (value.category === 'weapon' || value.category === 'subWeapon') &&
    isString(value.part) &&
    isString(value.englishName) &&
    isStringArray(value.classGroupKeys) &&
    isNullableString(value.handType) &&
    isNullableString(value.weaponConstant) &&
    (value.attackSpeed == null || Number.isFinite(value.attackSpeed)) &&
    (value.allowedJobIds === undefined || isStringArray(value.allowedJobIds))
  )
}

const textFields = ['jobName', 'englishName', 'affiliation', 'mainStat', 'subStat']
const arrayFields = ['classGroup', 'primaryWeapons', 'secondaryWeapons']

// Validate the transport shape while allowing incomplete editor inputs.
function isDraft(value: unknown, jobId: string): value is JobDraft {
  return (
    isRecord(value) &&
    hasFields(
      value,
      ['jobId', 'revision', 'newWeaponTypes', ...textFields, ...arrayFields],
      ['race', 'advancementJobIds', 'pendingDbEdit', 'classKey', 'displayName']
    ) &&
    value.jobId === jobId &&
    typeof value.revision === 'number' &&
    Number.isSafeInteger(value.revision) &&
    value.revision >= 0 &&
    textFields.every((field) => isString(value[field])) &&
    arrayFields.every((field) => isStringArray(value[field])) &&
    Array.isArray(value.newWeaponTypes) &&
    Array.from(value.newWeaponTypes).every(isWeapon) &&
    (value.classKey === undefined || isString(value.classKey)) &&
    (value.displayName === undefined || isString(value.displayName)) &&
    (value.race === undefined || isString(value.race)) &&
    (value.advancementJobIds === undefined || isStringArray(value.advancementJobIds)) &&
    (value.pendingDbEdit === undefined || typeof value.pendingDbEdit === 'boolean')
  )
}

function isInput(value: unknown): value is JobEditorDraftInput {
  return (
    isRecord(value) &&
    hasFields(value, ['jobId', 'classKey', 'version', 'draft', 'baseline']) &&
    isCatalogJobId(value.jobId) &&
    isJobClassKey(value.classKey) &&
    isJobDataVersion(value.version) &&
    isDraft(value.draft, value.jobId) &&
    isDraft(value.baseline, value.jobId)
  )
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

const directoryFor = (dataRoot: string): string => resolve(dataRoot, '.job-editor-drafts')

function pathFor(dataRoot: string, classKey: unknown): string {
  if (!isJobClassKey(classKey)) throw new Error('Invalid job class key')
  return join(directoryFor(dataRoot), `${classKey}.json`)
}

async function assertDirectories(directory: string): Promise<void> {
  const parent = dirname(directory)
  if (parent !== directory) await assertDirectories(parent)
  const info = await lstat(directory).catch((error: unknown) => {
    if (!isMissing(error)) throw error
    return null
  })
  if (info && !info.isDirectory())
    throw new Error(`Unsafe job editor draft directory: ${directory}`)
}

async function assertRegularFile(path: string): Promise<void> {
  try {
    if (!(await lstat(path)).isFile()) throw new Error(`Unsafe job editor draft path: ${path}`)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
}

let queue: Promise<unknown> = Promise.resolve()

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation)
  queue = result.catch(() => {})
  return result
}

export async function writeJobEditorDraft(dataRoot: string, input: unknown): Promise<void> {
  if (!isInput(input)) throw new Error('Invalid job editor draft')
  const path = pathFor(dataRoot, input.classKey)
  const directory = dirname(path)
  return serialize(async () => {
    await assertDirectories(directory)
    await mkdir(directory, { recursive: true })
    await assertDirectories(directory)
    await assertRegularFile(path)
    await writeDraft(path, { ...input, savedAt: new Date().toISOString() })
  })
}

async function writeDraft(path: string, stored: JobEditorDraft): Promise<void> {
  const directory = dirname(path)
  const temp = join(directory, `${randomUUID()}.tmp`)
  const file = await open(temp, 'wx', 0o600)
  try {
    try {
      await file.writeFile(JSON.stringify(stored))
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temp, path)
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

export function moveJobEditorDraft(
  dataRoot: string,
  from: string,
  to: string,
  persist?: () => Promise<void>
): Promise<void> {
  const source = pathFor(dataRoot, from)
  const destination = pathFor(dataRoot, to)
  return serialize(async () => {
    await assertDirectories(dirname(source))
    const stored = await readDraft(source, from)
    if (!stored) return persist?.()
    if (await readDraft(destination, to))
      throw new Error('새 Key의 임시 저장 파일이 이미 있습니다.')
    const rekey = (draft: JobDraft) =>
      draft.classKey === from ? { ...draft, classKey: to } : draft
    await writeDraft(destination, {
      ...stored,
      classKey: to,
      baseline: rekey(stored.baseline),
      draft: rekey(stored.draft)
    })
    try {
      await persist?.()
    } catch (error) {
      await unlink(destination)
      throw error
    }
    await unlink(source)
  })
}

async function readDraft(path: string, classKey: string): Promise<JobEditorDraft | null> {
  await assertRegularFile(path)
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW).catch(
    (error: unknown) => {
      if (!isMissing(error)) throw error
      return null
    }
  )
  if (!file) return null
  let value: unknown
  try {
    value = JSON.parse(await file.readFile('utf8'))
  } finally {
    await file.close()
  }
  if (isRecord(value)) {
    const { savedAt, ...input } = value
    if (
      isInput(input) &&
      input.classKey === classKey &&
      isString(savedAt) &&
      Number.isFinite(Date.parse(savedAt))
    )
      return { ...input, savedAt }
  }
  throw new Error('Invalid stored job editor draft')
}

export async function readJobEditorDraft(
  dataRoot: string,
  classKey: unknown
): Promise<JobEditorDraft | null> {
  if (!isJobClassKey(classKey)) throw new Error('Invalid job class key')
  const path = pathFor(dataRoot, classKey)
  return serialize(async () => {
    await assertDirectories(dirname(path))
    return readDraft(path, classKey)
  })
}

export async function clearJobEditorDraft(dataRoot: string, classKey: unknown): Promise<void> {
  const path = pathFor(dataRoot, classKey)
  return serialize(async () => {
    await assertDirectories(dirname(path))
    await assertRegularFile(path)
    await unlink(path).catch((error: unknown) => {
      if (!isMissing(error)) throw error
    })
  })
}

export async function listJobEditorDrafts(dataRoot: string): Promise<JobEditorDraftSummary[]> {
  return serialize(async () => {
    const directory = directoryFor(dataRoot)
    await assertDirectories(directory)
    const entries = await readdir(directory, { withFileTypes: true }).catch((error: unknown) => {
      if (!isMissing(error)) throw error
      return []
    })
    const summaries: JobEditorDraftSummary[] = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue
      const classKey = entry.name.slice(0, -5)
      if (!isJobClassKey(classKey)) continue
      // One unreadable file must not hide the recovery notice for the others.
      const stored = await readDraft(join(directory, entry.name), classKey).catch(() => null)
      if (!stored) continue
      const { jobId, version, savedAt } = stored
      summaries.push({ jobId, classKey, version, savedAt })
    }
    return summaries.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  })
}
