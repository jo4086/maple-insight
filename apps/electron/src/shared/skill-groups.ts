import type {
  SkillGroup,
  SkillGroupChanges,
  SkillGroupMember,
  HiddenSkill
} from '@maple/db/admin/skill-group'
export type { SkillGroup, SkillGroupChanges, SkillGroupMember, HiddenSkill }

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
export type GroupData = { groups: SkillGroup[]; hidden: HiddenSkill[]; candidates: Candidate[] }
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
