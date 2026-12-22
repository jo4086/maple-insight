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
  /** 0번이 대표 */
  members: { skillId: string; skillName: string; jobId: string }[]
}
