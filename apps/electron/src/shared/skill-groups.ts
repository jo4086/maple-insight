import type {
  SkillGroup,
  SkillGroupChanges,
  SkillGroupMember,
  HiddenSkill
} from '@maple/db/admin/skill-group'
export type { SkillGroup, SkillGroupChanges, SkillGroupMember, HiddenSkill }
export type { LinkSkill, LinkSkillMember, LinkSkillRole } from '@maple/db/admin/link-skill'
export type { SkillMemo } from '@maple/db/admin/skill-memo'

export type CandidateMember = SkillGroupMember & {
  jobName: string
  invisible: boolean
  formula: string
}
export type Candidate = {
  name: string
  kind: 'copy' | 'same' | 'diff'
  formulaCount: number
  jobCount: number
  invisibleCount: number
  members: CandidateMember[]
}
export type GroupData = {
  groups: SkillGroup[]
  hidden: HiddenSkill[]
  candidates: Candidate[]
  /** 후보 계산에서 뺀 jobID 수(1~3차 제외를 켰을 때) */
  excludedJobCount?: number
}
export type GroupListOptions = { excludeLowStages?: boolean }
export type GroupAction = {
  changes: SkillGroupChanges
  hideCreated?: boolean
  restore?: SkillGroup[]
}
export type GroupResult = { groups: SkillGroup[]; changed: number; warning?: string }
export function target({ key, revision }: SkillGroup) {
  return { key, expectedRevision: revision }
}
export type SkillDetailRequest = { version: string; skillId: string }
export type SkillDetail = {
  skill: Record<string, string>
  h: Record<string, string> | null
  common: { name: string; value: string }[]
  levels: { level: number; desc: string }[]
  maxLevel: number
}
