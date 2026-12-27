import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { UpdateResult } from '../../../shared/news'
import type {
  PatchDetail,
  PatchDetailResult,
  PatchListResult,
  PatchNote,
  PatchNotice,
  PatchSide,
  PatchSkill,
  PatchSummary
} from '../../../shared/patch-view'
import type { RawNoticeDetail } from '../news/nexon-notices'

type NoticeModule = typeof import('@maple/db/admin/notice-skills')
type PatchModule = typeof import('@maple/db/admin/skill-patch')
type JobClass = { displayName: string; advancements: { jobId: string }[] }

export type PatchViewDeps = {
  dataRoot: () => string
  listNotices: () => Promise<UpdateResult>
  fetchDetail: (noticeId: number) => Promise<RawNoticeDetail | null>
  loadJobs: () => Promise<JobClass[]>
  loadModules: () => Promise<{ notice: NoticeModule; patch: PatchModule }>
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d
  }
  return 0
}

/** 5차 공용(4000x) · 6차 공용(5000x) jobID는 직업 이름 대신 묶음 이름을 쓴다. */
export function sharedJobName(jobId: string): string | null {
  if (/^4000[0-5]$/.test(jobId)) return '5차 공용'
  if (/^5000\d$/.test(jobId)) return '6차 공용'
  return null
}

const side = (
  s: {
    name: string
    desc: string
    level: string | null
    levelDesc: string | null
  } | null
): PatchSide | null =>
  s ? { name: s.name, desc: s.desc, level: s.level, levelDesc: s.levelDesc } : null

/** 공지 기반 패치 보기. 결과는 DB에 쓰지 않고 그때그때 계산한다(공지 본문만 data/notices에 저장). */
export function createPatchView(deps: PatchViewDeps) {
  let summaries: { at: number; result: Extract<PatchListResult, { status: 'ok' }> } | undefined
  const details = new Map<string, PatchDetail>()
  const noticeDir = () => join(deps.dataRoot(), 'notices')
  type Env = PatchSummary['environment']
  const versionDir = (env: Env, version: string) => join(deps.dataRoot(), env, version, 'json')

  async function versions(env: Env): Promise<string[]> {
    const names = await readdir(join(deps.dataRoot(), env)).catch(() => [] as string[])
    const ready = await Promise.all(
      names.map(async (v) =>
        /^\d+\.\d+\.\d+$/.test(v) &&
        (await stat(join(versionDir(env, v), 'ms_skill.json')).catch(() => null))
          ? v
          : null
      )
    )
    return ready.filter((v): v is string => v !== null).sort(compareVersions)
  }

  async function readCachedNotice(noticeId: number): Promise<RawNoticeDetail | null> {
    try {
      return JSON.parse(
        await readFile(join(noticeDir(), `${noticeId}.json`), 'utf8')
      ) as RawNoticeDetail
    } catch {
      return null
    }
  }

  async function cachedNotices(): Promise<PatchNotice[]> {
    const files = (await readdir(noticeDir()).catch(() => [] as string[])).filter((f) =>
      /^\d+\.json$/.test(f)
    )
    const list = await Promise.all(
      files.map(async (f) => {
        const noticeId = Number(f.slice(0, -5))
        const d = await readCachedNotice(noticeId)
        return d ? { noticeId, title: d.title, date: d.date, url: d.url } : null
      })
    )
    return list.filter((n): n is PatchNotice => n !== null)
  }

  async function list(refresh = false): Promise<PatchListResult> {
    if (!refresh && summaries && Date.now() - summaries.at < 300_000) return summaries.result
    const { notice } = await deps.loadModules()
    const all = await versions('production')
    const known = new Map((await cachedNotices()).map((n) => [n.noticeId, n]))
    const latest = await deps.listNotices()
    // 공지 목록 API는 최근 20개만 준다. 데이터가 있는 버전의 공지 본문은 받아서 저장해 둔다.
    if (latest.status === 'ok') {
      await mkdir(noticeDir(), { recursive: true })
      for (const n of latest.notices) {
        if (known.has(n.noticeId)) continue
        const v = notice.noticeVersion(n.title)?.version
        if (!v || !all.includes(v)) continue
        const raw = await deps.fetchDetail(n.noticeId)
        if (!raw) continue
        await writeFile(join(noticeDir(), `${n.noticeId}.json`), JSON.stringify(raw))
        known.set(n.noticeId, {
          noticeId: n.noticeId,
          title: raw.title,
          date: raw.date,
          url: raw.url
        })
      }
    }
    const patches: PatchSummary[] = []
    for (let i = 1; i < all.length; i++) {
      const own = [...known.values()]
        .filter((n) => notice.noticeVersion(n.title)?.version === all[i])
        .sort((a, b) => a.noticeId - b.noticeId)
      if (own.length)
        patches.push({
          environment: 'production',
          version: all[i],
          previous: all[i - 1],
          notices: own
        })
    }
    patches.sort((a, b) => compareVersions(b.version, a.version))
    // 테섭: 공지는 맞추지 않고, 데이터가 있는 이웃 버전끼리 비교한다.
    const tests = await versions('test')
    for (let i = tests.length - 1; i > 0; i--)
      patches.push({ environment: 'test', version: tests[i], previous: tests[i - 1], notices: [] })
    const result = { status: 'ok' as const, patches, offline: latest.status !== 'ok' }
    summaries = { at: Date.now(), result }
    return result
  }

  async function readTables(env: Env, version: string) {
    const read = async (file: string) =>
      JSON.parse(await readFile(join(versionDir(env, version), file), 'utf8'))
    const [skills, levels, commons] = await Promise.all([
      read('ms_skill.json'),
      read('ms_skillLevel.json'),
      read('ms_skillCommon.json')
    ])
    return { skills, levels, commons }
  }

  async function build(summary: PatchSummary): Promise<PatchDetail> {
    const { notice, patch } = await deps.loadModules()
    const [jobs, previous, current] = await Promise.all([
      deps.loadJobs(),
      readTables(summary.environment, summary.previous),
      readTables(summary.environment, summary.version)
    ])
    const jobNames = jobs.map((j) => j.displayName)
    const jobIds = Object.fromEntries(
      jobs.map((j) => [j.displayName, j.advancements.map((a) => String(a.jobId))])
    )
    const jobById = new Map<string, string>()
    for (const j of jobs)
      for (const a of j.advancements) jobById.set(String(a.jobId), j.displayName)

    const matches: Parameters<PatchModule['classifyPatch']>[1] = []
    for (const n of summary.notices) {
      const raw = await readCachedNotice(n.noticeId)
      if (!raw) continue
      const mentions = notice.parseNoticeMentions(notice.noticeLines(raw.contents), {
        jobNames,
        titleJob: notice.titleJob(raw.title, jobNames)
      })
      matches.push(
        ...notice
          .matchMentions(mentions, { skills: current.skills, previous: previous.skills, jobIds })
          .map((m) => ({ ...m, noticeId: n.noticeId }))
      )
    }
    const changes = patch.diffSkillTables(previous, current)
    const result = patch.classifyPatch(changes, matches)
    const skillById = new Map<string, { jobID: unknown; skillName: string; invisible?: string }>(
      current.skills.map(
        (s: { skillID: unknown; jobID: unknown; skillName: string; invisible?: string }) => [
          String(s.skillID),
          s
        ]
      )
    )

    const toSkill = (
      skillId: string,
      status: PatchSkill['status'],
      change: (typeof changes)[number] | null,
      mentions: { noticeId: number; heading: string | null; changes: PatchNote['changes'] }[]
    ): PatchSkill => {
      const row = skillById.get(skillId)
      const snap = change?.after ?? change?.before
      const notes: PatchNote[] = []
      for (const m of mentions) {
        const note = notes.find((x) => x.noticeId === m.noticeId && x.heading === m.heading)
        if (note)
          note.changes.push(
            ...m.changes.filter((c) => !note.changes.some((x) => x.text === c.text))
          )
        else notes.push({ noticeId: m.noticeId, heading: m.heading, changes: [...m.changes] })
      }
      return {
        skillId,
        jobId: snap?.jobId ?? (row ? String(row.jobID) : ''),
        name: snap?.name ?? row?.skillName.trim() ?? skillId,
        status,
        kind: change?.kind ?? null,
        parts: change?.parts ?? [],
        invisible: snap?.invisible ?? row?.invisible === 'True',
        before: side(change?.before ?? null),
        after: side(change?.after ?? null),
        commons: change?.commons ?? [],
        notes
      }
    }
    const jobOf = (s: PatchSkill, mentionJob: string | null) =>
      mentionJob ?? jobById.get(s.jobId) ?? sharedJobName(s.jobId) ?? '기타'

    const grouped = new Map<string, PatchSkill[]>()
    for (const [entries, status] of [
      [result.confirmed, 'confirmed'],
      [result.noticeOnly, 'noticeOnly']
    ] as const) {
      for (const e of entries) {
        const s = toSkill(e.skillId, status, e.change, e.mentions)
        const job = jobOf(s, e.mentions.find((m) => m.job)?.job ?? null)
        grouped.set(job, [...(grouped.get(job) ?? []), s])
      }
    }
    // 테섭은 공지가 없으니 데이터 변경을 직업별로 묶는다.
    const test = summary.environment === 'test'
    if (test)
      for (const c of result.unannounced) {
        const s = toSkill(c.skillId, 'unannounced', c, [])
        const job = jobOf(s, null)
        grouped.set(job, [...(grouped.get(job) ?? []), s])
      }
    // 직업 순서는 DB 직업 목록 순서, 그 밖(공용 · 기타)은 뒤에
    const order = (job: string) => {
      const i = jobNames.indexOf(job)
      return i < 0 ? jobNames.length + (job === '기타' ? 2 : 1) : i
    }
    const jobsList = [...grouped.entries()]
      .sort(([a], [b]) => order(a) - order(b))
      .map(([job, skills]) => ({
        job,
        skills: skills.sort(
          (a, b) =>
            Number(a.status !== 'confirmed') - Number(b.status !== 'confirmed') ||
            Number(a.invisible) - Number(b.invisible) ||
            Number(a.skillId) - Number(b.skillId)
        )
      }))
    return {
      ...summary,
      jobs: jobsList,
      unannounced: (test ? [] : result.unannounced)
        .map((c) => toSkill(c.skillId, 'unannounced', c, []))
        .sort(
          (a, b) =>
            Number(a.invisible) - Number(b.invisible) || Number(a.skillId) - Number(b.skillId)
        ),
      unmatched: result.unmatched.map(({ noticeId, job, heading, name }) => ({
        noticeId,
        job,
        heading,
        name
      })),
      quietJobs: jobNames.filter((j) => !grouped.has(j))
    }
  }

  async function detail(version: string): Promise<PatchDetailResult> {
    try {
      const hit = details.get(version)
      if (hit) return { status: 'ok', detail: hit }
      const listed = await list()
      if (listed.status !== 'ok') return listed
      const summary = listed.patches.find((p) => p.version === version)
      if (!summary) return { status: 'error', message: `${version} 패치를 찾지 못했습니다.` }
      const built = await build(summary)
      details.set(version, built)
      return { status: 'ok', detail: built }
    } catch (error) {
      return {
        status: 'error',
        message: `패치 정보를 만들지 못했습니다: ${(error as Error).message}`
      }
    }
  }

  return {
    list: async (refresh?: boolean): Promise<PatchListResult> => {
      try {
        return await list(refresh)
      } catch (error) {
        return {
          status: 'error',
          message: `패치 목록을 읽지 못했습니다: ${(error as Error).message}`
        }
      }
    },
    detail
  }
}
