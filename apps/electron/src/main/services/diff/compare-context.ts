import { lstat } from 'node:fs/promises'
import { join } from 'node:path'

import {
  comparisonFiles,
  type ContextRequest,
  type ContextResponse,
  type Reference,
  type JobContext,
  type SkillContext
} from '../../../shared/compare-context'
import type {
  ListComparableFilesRequest,
  RawDataComparison,
  RawDataRecord
} from '../../../shared/raw-data-diff'
import { jobClassRepository, type DatabaseJobClass } from '../jobs/job-db-repository'

import {
  assertNoSymlinks,
  assertRequestVersions,
  readRawInput,
  resolveRawVersion,
  readStoredComparison
} from './raw-data-diff-service'

function isReference(value: unknown): value is Reference {
  const ref = value as Partial<Reference> | null
  return (
    !!ref &&
    (ref.field === 'jobID' || ref.field === 'skillID') &&
    typeof ref.id === 'string' &&
    ref.id.length <= 128 &&
    typeof ref.deleted === 'boolean'
  )
}
export function isContextRequest(value: ListComparableFilesRequest): value is ContextRequest {
  const request = value as Partial<ContextRequest>
  return (
    Array.isArray(request.references) &&
    request.references.length <= 100 &&
    request.references.every(isReference) &&
    (request.detail === undefined || isReference(request.detail))
  )
}

type ClassInfo = Pick<DatabaseJobClass, 'displayName' | 'advancements' | 'active'>
type FileName = (typeof comparisonFiles)[number]
type Side = 'base' | 'compare'
type Load = (side: Side, file: FileName) => Promise<RawDataRecord[]>
const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

async function loadNames(load: Load, side: Side) {
  const jobs = new Map<string, string>()
  const skills = new Map<string, { name: string; jobId: string; maxLevel: string }>()
  for (const row of await load(side, 'ms_job.json')) jobs.set(text(row.jobID), text(row.jobName))
  for (const row of await load(side, 'ms_skill.json'))
    skills.set(text(row.skillID), {
      name: text(row.skillName),
      jobId: text(row.jobID),
      maxLevel: text(row.maxLevel)
    })
  return { jobs, skills }
}

async function loadDetails(load: Load, side: Side) {
  const descriptions = new Map<string, string>()
  const common = new Map<string, Map<string, string>>()
  for (const row of await load(side, 'ms_skillH.json'))
    descriptions.set(text(row.skillID), text(row.h))
  for (const row of await load(side, 'ms_skillCommon.json')) {
    const id = text(row.skillID)
    let items = common.get(id)
    if (!items) {
      items = new Map()
      common.set(id, items)
    }
    items.set(text(row.commonName), text(row.commonValue))
  }
  return { descriptions, common }
}

export async function buildContext(
  load: Load,
  readClasses: () => Promise<ClassInfo[]>,
  newSide: Side
) {
  const [base, compare, classes] = await Promise.all([
    loadNames(load, 'base'),
    loadNames(load, 'compare'),
    readClasses().catch(() => null)
  ])
  const sides = { base, compare }
  const oldSide = newSide === 'compare' ? 'base' : 'compare'
  const order = (deleted: boolean): [Side, Side] =>
    deleted ? [oldSide, newSide] : [newSide, oldSide]
  const links = new Map<string, { row: ClassInfo; stage: number }[]>()
  for (const row of classes ?? []) {
    if (!row.active) continue
    for (const { jobId, stage } of row.advancements) {
      const list = links.get(jobId) ?? []
      list.push({ row, stage })
      links.set(jobId, list)
    }
  }
  function job(id: string, deleted: boolean) {
    const [first, second] = order(deleted)
    const rawName = (key: string) => sides[first].jobs.get(key) || sides[second].jobs.get(key)
    const matches = links.get(id) ?? []
    const name =
      matches.map(({ row }) => row.displayName).join(' / ') || rawName(id) || '알 수 없는 jobID'
    const label = matches.length
      ? matches.map(({ row, stage }) => row.displayName + ' · ' + stage + '차').join(' / ')
      : classes && rawName(id)
        ? name + ' · 미분류'
        : name
    return { name, label, matches, rawName }
  }
  function skill({ id, deleted }: Reference) {
    const [first, second] = order(deleted)
    return sides[first].skills.get(id) ?? sides[second].skills.get(id)
  }
  function label(ref: Reference): string {
    if (ref.field === 'jobID') return job(ref.id, ref.deleted).label
    const found = skill(ref)
    return found?.name
      ? found.name + ' · ' + job(found.jobId, ref.deleted).name
      : '알 수 없는 skillID'
  }
  let details: Promise<Awaited<ReturnType<typeof loadDetails>>[]> | undefined
  async function skillDetail(ref: Reference): Promise<SkillContext> {
    const { id, deleted } = ref
    const found = skill(ref)
    details ??= Promise.all([loadDetails(load, 'base'), loadDetails(load, 'compare')])
    const [before, after] = await details
    const a = before.common.get(id),
      b = after.common.get(id)
    const [first, second] = order(deleted).map((side) => (side === 'base' ? before : after))
    return {
      field: 'skillID',
      id,
      name: found?.name || '알 수 없는 skillID',
      jobId: found?.jobId ?? '',
      jobLabel: job(found?.jobId ?? '', deleted).label,
      maxLevel: found?.maxLevel ?? '',
      h: first.descriptions.get(id) ?? second.descriptions.get(id) ?? '',
      common: [...new Set([...(a?.keys() ?? []), ...(b?.keys() ?? [])])].map((name) => ({
        name,
        base: a?.get(name),
        compare: b?.get(name)
      }))
    }
  }
  function changeCounts(result: RawDataComparison) {
    const counts = new Map<string, number>()
    function count(before?: RawDataRecord, after?: RawDataRecord): void {
      const ids = new Set<string>()
      for (const [row, side] of [
        [before, base],
        [after, compare]
      ] as const) {
        if (!row) continue
        const id = text(row.jobID) || side.skills.get(text(row.skillID))?.jobId
        if (id) ids.add(id)
      }
      for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    for (const row of result.add) count(undefined, row)
    for (const row of result.delete) count(row)
    for (const row of result.modify) count(row.before ?? row.identity, row.after ?? row.identity)
    return counts
  }
  function jobDetail({ id, deleted }: Reference, counts: JobContext['counts']): JobContext {
    const { label, matches, rawName } = job(id, deleted)
    const stages = new Map<string, number>()
    for (const { row } of matches)
      for (const { jobId, stage } of row.advancements) stages.set(jobId, stage)
    return {
      field: 'jobID',
      id,
      label,
      counts,
      advancements: [...stages]
        .map(([jobId, stage]) => ({ jobId, stage, name: rawName(jobId) || '—' }))
        .sort((a, b) => a.stage - b.stage)
    }
  }
  return { label, jobDetail, skillDetail, changeCounts }
}

async function stamp(root: string, path: string): Promise<string> {
  await assertNoSymlinks(root, path, true)
  const entry = await lstat(path).catch(() => null)
  return entry ? [entry.ino, entry.size, entry.ctimeMs].join('/') : ''
}

export function createContextReader() {
  let cached: { key: string; index: ReturnType<typeof buildContext> } | undefined
  const counts = new Map<string, { stamp: string; values: Map<string, number> | null }>()
  return async (
    root: string,
    request: ContextRequest,
    resolveVersion?: Parameters<typeof assertRequestVersions>[1]
  ): Promise<ContextResponse> => {
    const single = request.baseVersion === request.compareVersion
    const location = single ? await resolveRawVersion(request.baseVersion, resolveVersion) : null
    const versions = location
      ? { base: location, compare: location }
      : await assertRequestVersions(request, resolveVersion)
    const path = (side: Side, file: FileName) =>
      join(root, versions[side].environment, versions[side].version, 'json', file)
    const stamps = await Promise.all(
      (['base', 'compare'] as const).flatMap((side) =>
        comparisonFiles.map((file) => stamp(root, path(side, file)))
      )
    )
    const key = JSON.stringify([root, versions, stamps])
    if (cached?.key !== key) {
      counts.clear()
      const load: Load = async (side, file) => {
        try {
          const rows: unknown = JSON.parse(
            (await readRawInput(root, path(side, file))).toString('utf8')
          )
          return Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object') : []
        } catch {
          return []
        }
      }
      const newer =
        request.compareVersion.localeCompare(request.baseVersion, 'en', { numeric: true }) > 0
          ? 'compare'
          : 'base'
      cached = {
        key,
        index: buildContext(load, async () => (await jobClassRepository.read()).classes, newer)
      }
    }
    const entry = cached
    const index = await entry.index
    const response: ContextResponse = { labels: request.references.map(index.label) }
    const detail = request.detail
    if (detail?.field === 'skillID') response.detail = await index.skillDetail(detail)
    if (detail?.field === 'jobID') {
      const rows = single
        ? []
        : await Promise.all(
            comparisonFiles.map(async (filename) => {
              const signature = await stamp(
                root,
                join(root, 'diff', request.baseVersion + '_to_' + request.compareVersion, filename)
              )
              let item = entry === cached ? counts.get(filename) : undefined
              if (item?.stamp !== signature) {
                const result = await readStoredComparison(root, {
                  baseVersion: request.baseVersion,
                  compareVersion: request.compareVersion,
                  filename
                }).catch(() => null)
                item = { stamp: signature, values: result ? index.changeCounts(result) : null }
                if (entry === cached) counts.set(filename, item)
              }
              return { filename, count: item.values ? (item.values.get(detail.id) ?? 0) : null }
            })
          )
      response.detail = index.jobDetail(detail, rows)
    }
    return response
  }
}
