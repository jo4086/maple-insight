/** 패치 보기: 버전 사이 스킬 변경과 업데이트 공지를 맞춰 본다(공지 기반 스킬 변경 2 · 3단계, 2026-12-26). */

export type PatchNotice = { noticeId: number; title: string; date: string; url: string }

export type PatchSummary = {
  /** production: 공지와 맞춰 본다, test: 테섭은 공지 없이 데이터 변경만 직업별로(2026-12-27) */
  environment: 'production' | 'test'
  version: string
  previous: string
  notices: PatchNotice[]
}

export type PatchNoticeLine = { text: string; numbers: { from: string; to: string }[] }
export type PatchNote = { noticeId: number; heading: string | null; changes: PatchNoticeLine[] }
export type PatchSide = {
  name: string
  desc: string
  level: string | null
  levelDesc: string | null
}

export type PatchSkill = {
  skillId: string
  jobId: string
  name: string
  /** confirmed: 공지 + JSON 변경, noticeOnly: 공지만, unannounced: JSON만 */
  status: 'confirmed' | 'noticeOnly' | 'unannounced'
  kind: 'added' | 'removed' | 'changed' | null
  parts: ('name' | 'desc' | 'level' | 'common')[]
  invisible: boolean
  before: PatchSide | null
  after: PatchSide | null
  commons: { name: string; before: string | null; after: string | null }[]
  notes: PatchNote[]
}

export type PatchJob = { job: string; skills: PatchSkill[] }

export type PatchDetail = PatchSummary & {
  /** 공지에 나온 스킬(확정 · 공지에만)을 직업별로 */
  jobs: PatchJob[]
  /** 공지에 없는데 JSON이 바뀐 스킬 */
  unannounced: PatchSkill[]
  /** skillID를 못 찾은 공지 줄 */
  unmatched: { noticeId: number; job: string | null; heading: string | null; name: string }[]
  /** 이번 패치에 공지 언급이 없는 직업 */
  quietJobs: string[]
}

export type PatchListResult =
  { status: 'ok'; patches: PatchSummary[]; offline: boolean } | { status: 'error'; message: string }

export type PatchDetailResult =
  { status: 'ok'; detail: PatchDetail } | { status: 'error'; message: string }
