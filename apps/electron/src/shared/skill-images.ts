export type SkillImageIdentity = {
  jobId: string
  skillId: string
}

export type ListSkillImagesRequest = {
  version: string
  identities: SkillImageIdentity[]
}

export type SkillImageData = SkillImageIdentity & {
  icon: string | null
  iconMouseOver: string | null
  iconDisabled: string | null
}

export type ExtractSkillImagesRequest = {
  version: string
  representativeJobId: string
}

export type ExtractSkillImagesResult = {
  jobs: number
  created: number
  reused: number
  missing: number
  failed: number
  missingJobs: number
}

export type ExtractAllSkillImagesRequest = {
  version: string
}

export type SkillImageExtractionProgress = {
  version: string
  /** loading: WZ·팩을 불러오는 중, extracting: 전직 IMG를 순서대로 추출하는 중 */
  phase: 'loading' | 'extracting'
  processedJobs: number
  totalJobs: number
  currentJobId: string | null
  created: number
  reused: number
  missing: number
  failed: number
}
