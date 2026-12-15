import type { ListComparableFilesRequest } from './raw-data-diff'

export const comparisonFiles = [
  'ms_job.json',
  'ms_skill.json',
  'ms_skillH.json',
  'ms_skillCommon.json'
] as const
export type Reference = { field: 'jobID' | 'skillID'; id: string; deleted: boolean }
export type ContextRequest = ListComparableFilesRequest & {
  references: Reference[]
  detail?: Reference
}
export type JobContext = {
  field: 'jobID'
  id: string
  label: string
  advancements: { jobId: string; stage: number; name: string }[]
  counts: { filename: string; count: number | null }[]
}
export type SkillContext = {
  field: 'skillID'
  id: string
  name: string
  jobId: string
  jobLabel: string
  maxLevel: string
  h: string
  common: { name: string; base?: string; compare?: string }[]
}
export type ContextResponse = { labels: string[]; detail?: JobContext | SkillContext }
export type ReadContext = (request: ContextRequest) => Promise<ContextResponse>
