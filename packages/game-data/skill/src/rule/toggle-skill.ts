import type { FinalClassNameKey } from '@maple/data-core';

/**
 * 스킬 전환 트리거(사용자 2026-12-24): 트리거 스킬을 쓰면 원래 스킬이 다른 형태로 바뀐다.
 * 예: 섀도어 살생유택 → 절개 / 절개 : 멸(1.2.419 사냥용 · 보스용 분리).
 * 트리거와 바뀐 형태는 원래 스킬의 부속으로 본다(스킬 목록에서 원래 스킬 아래, DB skill_parts).
 * 원본에 없는 이름(분리 전 버전)은 넘어간다. 같은 이름 행이 여럿이면 보이는 행을 부모로 쓴다.
 */
export type ToggleSkill = {
  job: FinalClassNameKey;
  /** 원래 스킬(부모) */
  skill: string;
  /** 트리거 스킬 */
  trigger: string;
  /** 트리거로 바뀌는 다른 형태 */
  alternates: readonly string[];
};

export const toggleSkills = [
  { job: 'shadower', skill: '절개', trigger: '살생유택', alternates: ['절개 : 멸'] },
  { job: 'battle-mage', skill: '그림 리퍼', trigger: '언홀리 팩트', alternates: ['그림 리퍼 : 언바운드'] },
  // 렌 4차. 6차 예인 VI ↔ 일격예인 VI는 마스터리 문서(sixth/md/mastery-core.md)에 있다.
  { job: 'len', skill: '매화검 3초식 : 예인', trigger: '오도', alternates: ['매화검 3초식 : 일격예인'] },
] as const satisfies readonly ToggleSkill[];
