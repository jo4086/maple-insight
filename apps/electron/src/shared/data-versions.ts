export type UpdateDataVersionReleaseDateRequest = {
  version: string
  releasedOn: string | null
}

export type CopyDataVersionRequest = {
  sourceVersion: string
  targetVersion: string
}

export type DeleteDataVersionRequest = {
  version: string
  confirmationVersion: string
}

export type MinorPatch = {
  minor: number
  patchedAt: string
  checkedAt: string
  result: 'unchanged' | 'changed'
  files: string[]
}

export type RegisteredDataVersion = {
  lastMinorPatch?: MinorPatch
  version: string
  environment: 'production' | 'test' | 'copy'
  releasedOn: string | null
  createdAt: string
  status: 'ready' | 'importing'
}
