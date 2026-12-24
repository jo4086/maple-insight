/** 5차·6차 코어 스킬 분류. 규칙: packages/database/db/docs/REQUESTS/REQ004/core-job-ids.md */
export type CoreTier = 'fifth' | 'sixth'

export type CoreRow = {
  skillId: string
  skillName: string
  jobId: string
  invisible: boolean
  /** 구분 안의 작은 묶음(예: 액티브, 전사, 단순형, 히어로) */
  group: string
  /** 강화 코어의 대상 스킬 이름 또는 직업 이름 */
  source?: string
}

export type CoreSection = { id: string; label: string; rows: CoreRow[] }

/** 직업 DB에서 읽은 직업 이름·직업군·6차 jobID. DB를 못 읽으면 비어 있다. */
export type CoreJobs = {
  names: Record<string, string>
  branches: Record<string, string[]>
  sixth: string[]
}

export type CoreList = {
  sections: CoreSection[]
  /** 직업 DB를 읽었는지(못 읽으면 직업 이름·6차 jobID가 빈다) */ jobsLoaded: boolean
}
