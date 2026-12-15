import { lstat } from 'node:fs/promises'
import { join } from 'node:path'

import type { Candidate, CandidateMember, SkillGroup } from '../../shared/skill-groups'

import { assertNoSymlinks, readRawInput, resolveRawVersion } from './diff/raw-data-diff-service'

type Row = Record<string, string>
export function indexSkills(skills: Row[], common: Row[], jobs: Row[]) {
  const names = new Map(jobs.map((r) => [String(r.jobID), r.jobName]))
  const formulas = new Map<string, Set<string>>()
  for (const r of common) {
    const id = String(r.skillID)
    const entries = formulas.get(id) ?? new Set<string>()
    entries.add(JSON.stringify([r.commonName, r.commonValue]))
    formulas.set(id, entries)
  }
  const index = new Map<string, CandidateMember & { signature: string }>()
  for (const row of skills) {
    const skillId = String(row.skillID),
      jobId = String(row.jobID)
    const entries = [...(formulas.get(skillId) ?? [])].sort()
    index.set(skillId, {
      skillId,
      jobId,
      skillName: row.skillName ?? '',
      jobName: names.get(jobId) ?? '',
      invisible: /^(true|1)$/i.test(row.invisible),
      signature: JSON.stringify(entries),
      formula: entries
        .map((entry) => {
          const [key, value] = JSON.parse(entry)
          return key + '=' + value
        })
        .join(' · ')
    })
  }
  return index
}

// The version cache replaces its index whenever a source file changes.
const candidateCache = new WeakMap<
  ReturnType<typeof indexSkills>,
  { membership: string; rows: Candidate[] }
>()
export function candidates(
  index: ReturnType<typeof indexSkills>,
  groups: SkillGroup[]
): Candidate[] {
  const taken = new Set(groups.flatMap((g) => g.members.map((m) => m.skillId)))
  const membership = JSON.stringify([...taken].sort())
  const cached = candidateCache.get(index)
  if (cached?.membership === membership) return cached.rows
  const byName = new Map<string, (CandidateMember & { signature: string })[]>()
  for (const m of index.values()) {
    const name = m.skillName.trim()
    if (!name || taken.has(m.skillId)) continue
    const rows = byName.get(name) ?? []
    rows.push(m)
    byName.set(name, rows)
  }
  const result: Candidate[] = []
  for (const [name, rows] of byName) {
    const jobCount = new Set(rows.map((m) => m.jobId)).size
    if (jobCount < 2) continue
    const formulaCount = new Set(rows.map((m) => m.signature)).size
    const copy = rows.every((m) => m.skillId.slice(-4) === rows[0].skillId.slice(-4))
    result.push({
      name,
      jobCount,
      formulaCount,
      kind: copy ? 'copy' : formulaCount === 1 ? 'same' : 'diff',
      invisibleCount: rows.filter((m) => m.invisible).length,
      members: rows.map(({ signature: _signature, ...member }) => member)
    })
  }
  result.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  candidateCache.set(index, { membership, rows: result })
  return result
}

export function skillSource() {
  const cache = new Map<string, { stamp: string; index: ReturnType<typeof indexSkills> }>()
  return async (
    root: string,
    version: string,
    resolve: Parameters<typeof resolveRawVersion>[1]
  ) => {
    const location = await resolveRawVersion(version, resolve)
    const dir = join(root, location.environment, version, 'json')
    const files = ['ms_skill', 'ms_skillCommon', 'ms_job'].map((name) => join(dir, name + '.json'))
    const stamp = (
      await Promise.all(
        files.map(async (file) => {
          await assertNoSymlinks(root, file, false)
          const stat = await lstat(file)
          return [stat.mtimeMs, stat.size].join(':')
        })
      )
    ).join('|')
    const cached = cache.get(dir)
    if (cached?.stamp === stamp) return cached.index
    const [skills, common, jobs] = await Promise.all(
      files.map(async (file) => {
        const rows: unknown = JSON.parse((await readRawInput(root, file)).toString('utf8'))
        if (!Array.isArray(rows)) throw new Error('Invalid data')
        return rows as Row[]
      })
    )
    const index = indexSkills(skills, common, jobs)
    if (cache.size >= 3) cache.delete(cache.keys().next().value!)
    cache.set(dir, { stamp, index })
    return index
  }
}
