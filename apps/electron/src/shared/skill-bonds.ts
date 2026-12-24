/**
 * 스킬 결합(5차 강화 코어·6차 마스터리 코어): 함께 레벨이 오르는 스킬 관계. 레벨 계산은 아직 하지 않는다.
 * 요청: docs/REQUESTS/skill-bonds.md, DB 초안: packages/database/db/docs/REQUESTS/REQ004/skill-bonds.md
 */
export type SkillBondTier = 'fifth' | 'sixth'

/** inferred = 추론, rep_pending = 추론·대표 미정, confirmed = 사용자 확정 */
export type SkillBondStatus = 'confirmed' | 'inferred' | 'rep_pending'

export type SkillBond = {
  /** `<차수>:<직업 key>:<대표 skillID>` */
  key: string
  tier: SkillBondTier
  /** 직업 DB key(예: hero) */
  job: string
  jobName: string
  status: SkillBondStatus
  /** 코어 이름(사용자 문서 fifth/md/enhancement-core.md 표기) */
  core?: string
  /** 6차 마스터리 코어 합성 아이콘 skillID(조각 순서, 사용자 문서 sixth/md/mastery-icon.md). 없으면 앱이 제목 순서로 채운다 */
  icons?: string[]
  /** part: 6차 스킬 코어의 부속(invisible이지만 조건부로 인게임에 보임, 주황 띠) */
  kind?: 'part'
  /** 0번이 대표 */
  /** part: 조건부로 인게임에 보이는 invisible 부속(주황 띠) */
  members: { skillId: string; skillName: string; jobId: string; part?: boolean }[]
}

/** 직업의 5차 강화 코어 하나(직업마다 6개). skillIds는 jobID 40000 강화 스킬, 코어 이름 순. */
export type FifthCore = { job: string; core: string; skillIds: string[] }

/** 직업의 코어 skillID 목록(사용자 정리 목록 @maple/data-skill/fifth → 1.2.422 원본). */
export type JobCoreLists = {
  /** 5차 스킬 코어(jobID 40001~40005) */
  fifthSkill: string[]
  /** 5차 공용(에르다 노바 등 + 소속군 축복·공용 + 직업군 공용) */
  fifthCommon: string[]
  /** 6차 강화 코어(jobID 50000, 5차 스킬 코어 이름 + 강화) */
  sixthEnhance: string[]
  /** 6차 스킬 코어인데 skillID가 <jobID>1500 아래인 것(마스터리 문서에 없는 보이는 스킬, 예: 듀얼블레이더 암영난참) */
  sixthSkillExtra?: string[]
}

/**
 * 6차 스킬 코어의 부속 스킬(사용자 규칙 2026-12-23, 추론 스크립트 infer-skill-bonds.ts).
 * show: 조건부로 인게임에 보이는 부속(invisible 숨기기에도 보임). false면 내부 스킬.
 * promoted: 부모 자체가 invisible이지만 스킬 코어로 올린 경우(아크 원초의 격류).
 */
export type SixthPart = {
  job: string
  jobName: string
  parent: string
  parentName: string
  promoted?: boolean
  /** doc: 문서가 정한 부속(DB seed 대상) */
  source?: 'doc'
  /** variant: 부모와 이름이 같은 변형(설명이 다르다: 소드 오브 버닝 소울 고정 상태). 사본이 아니라 부속. job이 빈 값이면 모든 직업 */
  members: { skillId: string; skillName: string; show: boolean; note?: string; variant?: boolean }[]
}

export type SkillBondData = {
  bonds: SkillBond[]
  fifthCores: FifthCore[]
  /** 직업 DB key → 코어 목록 */
  jobCores: Record<string, JobCoreLists>
  sixthParts: SixthPart[]
  /** 더미 skillID: 같은 이름 묶음에서 설명이 빈 행(data-admin skill-signals.ts dummySkills). 목록에서 숨김으로 본다 */
  dummies?: string[]
}
