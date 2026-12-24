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
  /** 이 버전에 이미지가 없어 원본이 같은 이전 버전 이미지를 쓸 때 그 버전 */
  sourceVersion?: string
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

/** 설치된 클라이언트의 Patcher.log에서 읽은 버전. 이미지 추출이 읽는 클라이언트와 같은 위치를 본다. */
export type InstalledClientVersion =
  | {
      status: 'detected'
      /** live: 본섭(`/Patch/`), test: 테스트 서버(`/PatchT/`) */
      server: 'live' | 'test'
      /** 예: Patch/00421/ → 1.2.421, PatchT/01192/ → 1.2.192 */
      version: string
      /** Patcher.log 마지막 수정 시각(ISO). 패처가 마지막으로 실행된 시점이다. */
      loggedAt: string
      minor: number | null
      patchedAt: string | null
      patchKind: 'regular' | 'minor'
      needsPatchCheck?: boolean
    }
  | { status: 'unknown'; reason: string }
