export type JobDbPreview = {
  hash: string
  expectedRevisions: Record<string, number>
  changes: {
    kind:
      | 'class'
      | 'attachment'
      | 'deactivation'
      | 'fields'
      | 'affiliation'
      | 'race'
      | 'weapon'
      | 'conflict'
    name: string
    details: { field: string; before?: string; after: string }[]
  }[]
}

export type JobDbApplyResult = { count: number }
