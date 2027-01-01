import { useCallback, useState } from 'react'

/**
 * 하이퍼 패시브 투자 선택(사용자 요청 2027-01-01). 직업(classKey)마다 9개 중 최대 5개를 고르고 localStorage에 둔다.
 * 스킬 목록 하이퍼 탭에서 고르고, 스킬 수치는 고른 것만 반영한다. 기본은 선택 없음.
 */
export const HYPER_PICK_LIMIT = 5
const KEY = 'maple-insight-hyper-passives'

function readAll(): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string[]>)
      : {}
  } catch {
    return {}
  }
}

export function readHyperPicks(classKey: string | undefined): string[] {
  const ids = classKey ? readAll()[classKey] : undefined
  return Array.isArray(ids)
    ? ids.filter((id) => typeof id === 'string').slice(0, HYPER_PICK_LIMIT)
    : []
}

/** 하나를 켜거나 끈다. 이미 5개면 켜지 않는다. 결과 목록을 돌려준다. */
export function toggleHyperPick(classKey: string, skillId: string, on: boolean): string[] {
  const current = readHyperPicks(classKey)
  const next = on
    ? current.includes(skillId) || current.length >= HYPER_PICK_LIMIT
      ? current
      : [...current, skillId]
    : current.filter((id) => id !== skillId)
  localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [classKey]: next }))
  return next
}

/** 선택을 통째로 바꾼다(랭커 상위 5개 적용). */
export function setHyperPicks(classKey: string, ids: string[]): string[] {
  const next = [...new Set(ids)].slice(0, HYPER_PICK_LIMIT)
  localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [classKey]: next }))
  return next
}

/** 저장된 선택이 있는지(한 번도 고르지 않은 직업만 랭커 상위 5개를 자동으로 넣는다) */
export function hasHyperPicks(classKey: string): boolean {
  return Array.isArray(readAll()[classKey])
}

export function useHyperPicks(classKey: string | undefined) {
  const [state, setState] = useState(() => ({ classKey, picks: readHyperPicks(classKey) }))
  // 직업이 바뀌면 그 직업의 선택을 다시 읽는다.
  const picks = state.classKey === classKey ? state.picks : readHyperPicks(classKey)
  if (state.classKey !== classKey) setState({ classKey, picks })
  const toggle = useCallback(
    (skillId: string, on: boolean) => {
      if (classKey) setState({ classKey, picks: toggleHyperPick(classKey, skillId, on) })
    },
    [classKey]
  )
  const replace = useCallback(
    (ids: string[]) => {
      if (classKey) setState({ classKey, picks: setHyperPicks(classKey, ids) })
    },
    [classKey]
  )
  return [picks, toggle, replace] as const
}
