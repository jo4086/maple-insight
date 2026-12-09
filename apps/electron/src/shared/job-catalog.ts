export type PromotedClass = {
  classKey: string
  displayName: string
  affiliation: string
  classGroup: string
  stages: { jobId: string; stage: number }[]
  createdAt: string
}

export type JobCatalog = {
  schemaVersion: 1
  hiddenJobIds: string[]
  promotedClasses: PromotedClass[]
}

export type SetJobsHiddenRequest = {
  jobIds: string[]
  hidden: boolean
}

/** jobID를 숫자 순으로 비교한다. 숫자가 같으면(예: '0'과 '000') 문자열로 비교한다. */
export function compareJobIds(a: string, b: string): number {
  return Number(a) - Number(b) || a.localeCompare(b)
}

export function isCatalogJobId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,5}$/.test(value)
}
