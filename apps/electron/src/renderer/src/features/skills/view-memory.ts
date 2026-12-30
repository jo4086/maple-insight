/**
 * 스킬 목록 · 스킬 수치 화면의 마지막 상태(모듈 메모리). 다른 화면에 다녀와도 되살리고, 앱을 다시 켜면 비어 있다.
 * 두 화면 사이 이동 버튼(사용자 요청 2026-12-30)이 서로의 상태를 읽어 같은 직업 · 마지막 탭으로 연다.
 */
export const listMemory = {
  /** 스킬 목록 URL 매개변수(jobId · stage · core …) */
  params: '',
  skillId: '',
  openCores: new Set<string>(),
  openParts: new Set<string>()
}

export const statsMemory: { classKey: string | null; attack: boolean } = {
  classKey: null,
  attack: false
}

/** 스킬 목록으로 갈 때의 매개변수: 마지막 차수 · 코어 탭은 두고 직업만 바꾼다. 고른 스킬은 다른 직업이면 지운다. */
export function listParamsFor(representativeJobId: string, last = listMemory.params): string {
  const params = new URLSearchParams(last)
  if (params.get('jobId') !== representativeJobId) params.delete('skillId')
  params.set('jobId', representativeJobId)
  return params.toString()
}
