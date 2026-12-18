import { createContext } from 'react'

import type { SkillCompare } from './skill-compare'

/** 정보 보기·비교 보기 버튼이 쓰는 현재 메인과 비교 목록. */
export type SkillInspect = {
  selection?: string
  inspect: (skillId: string) => void
  compare: SkillCompare
}

export const SkillInspectContext = createContext<SkillInspect | null>(null)
