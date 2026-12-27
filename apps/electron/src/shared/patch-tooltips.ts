/** 패치 툴팁: 두 클라이언트의 스킬 변경 툴팁 PNG(tools/maple-tooltip-compare, 2026-12-26) */

export type TooltipKind = 'changed' | 'added' | 'removed'

/** 고른 클라이언트 폴더. 버전은 그 폴더 Patcher.log에서 읽는다. */
export type TooltipClient = {
  /** 클라이언트 폴더(Windows 경로) */
  folder: string
  /** 그 안의 Data\\Base\\Base.wz */
  wzPath: string
  /** 서버 · 버전을 못 읽으면 null(비교는 그래도 할 수 있다) */
  server: 'live' | 'test' | null
  version: string | null
  /** 예: KMST-1.2.193. 못 읽으면 폴더 이름 */
  label: string
  /** 버전을 못 읽은 이유 */
  reason?: string
}

export type TooltipRunRequest = {
  oldFolder: string
  newFolder: string
  /** 결과 폴더 이름(저장 위치 아래에 만든다) */
  name: string
}

export type TooltipRunProgress =
  | { phase: 'build' }
  | { phase: 'load' }
  | { phase: 'compare'; message: string; done?: number; total?: number }

export type TooltipResultSummary = {
  name: string
  changed: number
  added: number
  removed: number
  createdAt: string | null
  seconds: number | null
}

export type TooltipImage = {
  file: string
  skillId: string
  /** 파일 이름의 대괄호 안(직업 이름) */
  job: string | null
  kind: TooltipKind
}

export type TooltipSettings = { outputRoot: string }
