import type { CoreJobs, CoreRow, CoreSection, CoreTier } from '../../shared/skill-cores'

import { cachedSource } from './skill-groups'

type Row = Record<string, string>

export const BRANCHES: Record<string, string> = {
  warrior: '전사',
  mage: '마법사',
  archer: '궁수',
  thief: '도적',
  pirate: '해적'
}
const BRANCH_JOB: Record<string, string> = {
  '40001': '전사',
  '40002': '마법사',
  '40003': '궁수',
  '40004': '도적',
  '40005': '해적'
}
/** 50000 강화 중 「<스킬>의 최종 데미지 n% 증가」 하나뿐인 단순형. */
const SIMPLE = /^.+의 최종 데미지 #\w+% 증가$/s

/** skillID에서 jobID 바로 뒤 한 자리(40000의 0 패시브·1 액티브·4 강화·7 특수). */
const digit = (r: Row) => String(r.skillID).charAt(String(r.jobID).length)
const isCoreJob = (jobId: string) => /^[45]000\d$/.test(jobId)
/** 직업 고유 스킬이 있는 jobID(코어·링크·미니게임 등 제외). */
const isJobSkill = (jobId: string) => jobId.length <= 5 && !isCoreJob(jobId) && !/^[89]/.test(jobId)

function row(r: Row, group: string, source?: string): CoreRow {
  return {
    skillId: String(r.skillID),
    skillName: r.skillName ?? '',
    jobId: String(r.jobID),
    invisible: /^(true|1)$/i.test(r.invisible),
    group,
    ...(source && { source })
  }
}

/** 「A/B 강화」에서 대상 스킬 이름들. */
export const enhanceTargets = (name: string) =>
  name
    .replace(/ 강화$/, '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)

/** 이름이 정확히 같은 스킬이 없으면 앞뒤가 같은 스킬(예: 서클 오브 마나 → 서클 오브 마나Ⅰ)로 찾는다. */
function owners(name: string, byName: Map<string, Set<string>>): Set<string> {
  const found = new Set<string>()
  for (const part of enhanceTargets(name)) {
    const exact = byName.get(part)
    if (exact) exact.forEach((j) => found.add(j))
    else
      for (const [n, jobs] of byName)
        if (n.startsWith(part) || n.endsWith(part)) jobs.forEach((j) => found.add(j))
  }
  return found
}

function describe(jobIds: Set<string>, jobs: CoreJobs) {
  const names = [...new Set([...jobIds].map((j) => jobs.names[j] ?? j))]
  return names.length > 3
    ? names.slice(0, 3).join(', ') + ' 외 ' + (names.length - 3)
    : names.join(', ')
}

const KNOWN = new Set(Object.values(BRANCHES))
/**
 * 강화 코어는 파일 순서가 직업군 순이라, 직업군을 하나로 정하지 못한 강화(여러 직업 공용 1차 스킬,
 * 직업 DB에 없는 직업)는 바로 앞 강화의 직업군을 따른다. 맨 앞이면 뒤의 첫 직업군을 쓴다.
 */
export function fillBranches(rows: CoreRow[]) {
  let last = rows.find((r) => KNOWN.has(r.group))?.group
  for (const r of rows) {
    if (KNOWN.has(r.group)) last = r.group
    else if (last) r.group = last
  }
}

function branchOf(jobIds: Set<string>, jobs: CoreJobs) {
  const all = new Set([...jobIds].flatMap((j) => jobs.branches[j] ?? []))
  return all.size === 1 ? [...all][0] : all.size ? '여러 직업군' : '직업 미확인'
}

/**
 * 파일 순서(ms_skill.json)를 그대로 지킨다. 강화 코어는 파일 순서가 직업군 → jobID 오름차순이다.
 * @param skills ms_skill 행, @param helps ms_skillH 행
 */
export function classifyCores(
  skills: Row[],
  helps: Row[],
  jobs: CoreJobs,
  tier: CoreTier
): CoreSection[] {
  const h = new Map(
    helps.map((r) => [
      String(r.skillID),
      String(r.h ?? '')
        .replace(/\\n/g, '\n')
        .trim()
    ])
  )
  const byName = new Map<string, Set<string>>()
  const coreByName = new Map<string, string>()
  for (const r of skills) {
    const name = (r.skillName ?? '').trim()
    if (!name) continue
    if (isJobSkill(String(r.jobID)))
      byName.set(name, (byName.get(name) ?? new Set()).add(String(r.jobID)))
    if (/^4000[1-5]$/.test(String(r.jobID)) && !coreByName.has(name))
      coreByName.set(name, String(r.jobID))
  }
  const section = (id: string, label: string, rows: CoreRow[]) => ({ id, label, rows })
  if (tier === 'fifth') {
    const common: CoreRow[] = [],
      enhance: CoreRow[] = [],
      special: CoreRow[] = [],
      branch: CoreRow[] = []
    for (const r of skills) {
      const jobId = String(r.jobID)
      if (jobId === '40000') {
        const d = digit(r)
        if (d === '0' || d === '1') common.push(row(r, d === '0' ? '패시브' : '액티브'))
        else if (d === '4') {
          const o = owners(r.skillName ?? '', byName)
          enhance.push(row(r, branchOf(o, jobs), describe(o, jobs) || undefined))
        } else if (d === '7') special.push(row(r, '특수 코어'))
      } else if (BRANCH_JOB[jobId]) branch.push(row(r, BRANCH_JOB[jobId]))
    }
    fillBranches(enhance)
    return [
      section('common', '공용 액티브·패시브', common),
      section('enhance', '강화 코어', enhance),
      section('special', '특수 코어', special),
      section('branch', '직업군 코어', branch)
    ]
  }
  const merged = skills.filter((r) => String(r.jobID) === '50006')
  const mergedNames = new Set(merged.map((r) => (r.skillName ?? '').trim()))
  const hasMerged = (name: string) =>
    enhanceTargets(name).some(
      (t) => mergedNames.has(t) || [...mergedNames].some((m) => m.startsWith(t + '('))
    )
  // 직업별 6차(직업 6차 jobID)는 스킬 목록 6차 탭이 보여 주므로 여기서는 뺀다(2026-12-24).
  const common: CoreRow[] = [],
    enhance: CoreRow[] = [],
    copies: CoreRow[] = []
  for (const r of skills) {
    const jobId = String(r.jobID)
    if (jobId === '50006') copies.push(row(r, (r.skillName ?? '').trim()))
    else if (/^5000\d$/.test(jobId)) {
      if (jobId === '50000' && digit(r) === '4') {
        const name = r.skillName ?? ''
        const kind = hasMerged(name)
          ? '병합형'
          : SIMPLE.test(h.get(String(r.skillID)) ?? '')
            ? '단순형'
            : '기타'
        const base = enhanceTargets(name)
          .map((t) => coreByName.get(t))
          .find(Boolean)
        enhance.push(row(r, kind, base ? BRANCH_JOB[base] : undefined))
      } else common.push(row(r, '공용'))
    }
  }
  return [
    section('common', '공용 코어', common),
    section('enhance', '강화 코어', enhance),
    section('merged', '병합 사본', copies)
  ]
}

export function coreSource() {
  return cachedSource(['ms_skill', 'ms_skillH'], ([skills, helps]) => ({ skills, helps }))
}

/** 직업 DB(listJobClasses)에서 직업 이름·직업군·6차 jobID를 모은다. */
export function coreJobs(
  classes: {
    displayName: string
    classGroupKeys: string[]
    advancements: { jobId: string; stage: unknown }[]
  }[]
): CoreJobs {
  const result: CoreJobs = { names: {}, branches: {}, sixth: [] }
  for (const c of classes) {
    const branches = c.classGroupKeys.map((k) => BRANCHES[k]).filter(Boolean)
    for (const a of c.advancements) {
      const jobId = String(a.jobId)
      const names = result.names[jobId]
      result.names[jobId] =
        names && names !== c.displayName ? names + '·' + c.displayName : c.displayName
      result.branches[jobId] = [...new Set([...(result.branches[jobId] ?? []), ...branches])]
      if (String(a.stage) === '6') result.sixth.push(jobId)
    }
  }
  return result
}

/**
 * 미배정 후보(코어 점검): 직업군 코어 jobID(40001~40005)의 보이는 스킬 중 어느 직업의 5차 스킬 코어 · 공용에도 없고
 * 더미도 아닌 것. 이름이 같은 행은 첫 행만. 새 직업 · 리마스터 때 직접 입력하지 않고 여기서 골라 배정한다.
 */
export function coreCandidates(skills: Row[], used: Set<string>, dummies: Set<string>) {
  const usedNames = new Set(
    skills.filter((r) => used.has(String(r.skillID))).map((r) => (r.skillName ?? '').trim())
  )
  const seen = new Set<string>()
  const out: { skillId: string; skillName: string; jobId: string; branch: string }[] = []
  for (const r of skills) {
    const jobId = String(r.jobID)
    const skillId = String(r.skillID)
    const name = (r.skillName ?? '').trim()
    if (!BRANCH_JOB[jobId] || String(r.invisible) === 'True' || !name) continue
    if (used.has(skillId) || usedNames.has(name) || dummies.has(skillId) || seen.has(name)) continue
    seen.add(name)
    out.push({ skillId, skillName: name, jobId, branch: BRANCH_JOB[jobId] })
  }
  return out
}
