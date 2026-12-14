import type { JobDraft } from './job-data'

export type JobEditorDraftSummary = {
  jobId: string
  classKey: string
  version: string
  savedAt: string
}

export type JobEditorDraftInput = Omit<JobEditorDraftSummary, 'savedAt'> & {
  draft: JobDraft
  baseline: JobDraft
}

export type JobEditorDraft = JobEditorDraftInput & Pick<JobEditorDraftSummary, 'savedAt'>

export function isJobDataVersion(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d+\.\d+\.\d+$/.test(value) &&
    value.split('.').every((part) => Number.isSafeInteger(Number(part))) &&
    value ===
      value
        .split('.')
        .map((part) => String(Number(part)))
        .join('.')
  )
}
