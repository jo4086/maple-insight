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
      | 'key-change'
      | 'confirmation'
      | 'unconfirmation'
      | 'confirmation-error'
    name: string
    details: { field: string; before?: string; after: string }[]
  }[]
}

export type JobDbApplyResult = { count: number }

export const confirmationFieldLabels: Record<string, string> = {
  displayName: '한글명',
  englishName: '영문명',
  key: 'Key',
  stage4JobId: '4차 jobID',
  classGroupKeys: '직업군',
  affiliationKey: '소속',
  mainStats: '주스탯'
}

export function describeConfirmationMissing(missing: readonly string[]): string {
  return missing.map((field) => confirmationFieldLabels[field] ?? field).join(', ')
}
