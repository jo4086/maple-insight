import { lstat } from 'node:fs/promises'
import { join } from 'node:path'

import type { Candidate, CandidateMember, SkillGroup, SkillDetail } from '../../shared/skill-groups'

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
  groups: SkillGroup[],
  /** 후보에서 뺄 jobID (정식 등록 직업의 1~3차). 직업마다 계산이 다른 계열 스킬이라 묶지 않는다. */
  excludeJobIds: ReadonlySet<string> = new Set()
): Candidate[] {
  const taken = new Set(groups.flatMap((g) => g.members.map((m) => m.skillId)))
  const membership = JSON.stringify([[...taken].sort(), [...excludeJobIds].sort()])
  const cached = candidateCache.get(index)
  if (cached?.membership === membership) return cached.rows
  const byName = new Map<string, (CandidateMember & { signature: string })[]>()
  for (const m of index.values()) {
    if (excludeJobIds.has(m.jobId)) continue
    const name = m.skillName.trim()
    if (!name) continue
    const rows = byName.get(name) ?? []
    rows.push(m)
    byName.set(name, rows)
  }
  const result: Candidate[] = []
  for (const [name, all] of byName) {
    if (!all.some((m) => m.jobId !== all[0].jobId)) continue
    const rows = all.filter((m) => !taken.has(m.skillId))
    // 한 번 후보에 오른 이름은 남은 스킬이 1개여도 남긴다(나머지를 단독·제외로 마저 정리하게).
    if (!rows.length) continue
    const jobCount = new Set(rows.map((m) => m.jobId)).size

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

export function cachedSource<T>(names: string[], build: (rows: Row[][]) => T) {
  const cache = new Map<string, { stamp: string; index: Promise<T> }>()
  return async (
    root: string,
    version: string,
    resolve: Parameters<typeof resolveRawVersion>[1]
  ) => {
    const location = await resolveRawVersion(version, resolve)
    const dir = join(root, location.environment, version, 'json')
    const files = names.map((name) => join(dir, name + '.json'))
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
    cache.delete(dir)
    if (cached?.stamp === stamp) {
      cache.set(dir, cached)
      return cached.index
    }
    const index = Promise.all(
      files.map(async (file) => {
        const rows: unknown = JSON.parse((await readRawInput(root, file)).toString('utf8'))
        if (!Array.isArray(rows)) throw new Error('Invalid data')
        return rows as Row[]
      })
    ).then(build)
    if (cache.size >= 2) cache.delete(cache.keys().next().value!)
    cache.set(dir, { stamp, index })
    try {
      return await index
    } catch (error) {
      if (cache.get(dir)?.index === index) cache.delete(dir)
      throw error
    }
  }
}
export function skillSource() {
  return cachedSource(['ms_skill', 'ms_skillCommon', 'ms_job'], ([skills, common, jobs]) =>
    indexSkills(skills, common, jobs)
  )
}

export function indexDetails([skills, descriptions, common, levels]: Row[][]) {
  const result = new Map<string, SkillDetail>()
  for (const skill of skills)
    result.set(String(skill.skillID), {
      skill,
      h: null,
      common: [],
      levels: [],
      maxLevel: Math.max(1, Number(skill.maxLevel) || 1)
    })
  for (const row of descriptions) {
    const detail = result.get(String(row.skillID))
    if (detail) detail.h = row
  }
  for (const row of common)
    result.get(String(row.skillID))?.common.push({ name: row.commonName, value: row.commonValue })
  for (const row of levels) {
    const detail = result.get(String(row.skillID))
    const level = Number(row.level)
    if (!detail || !Number.isInteger(level) || level < 1) continue
    detail.levels.push({ level, desc: row.levelDesc ?? '' })
  }
  return result
}
export function detailSource() {
  return cachedSource(['ms_skill', 'ms_skillH', 'ms_skillCommon', 'ms_skillLevel'], indexDetails)
}
