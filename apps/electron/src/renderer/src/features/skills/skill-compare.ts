import { useCallback, useMemo, useState } from 'react'

/**
 * 스킬 비교보기 목록. 비교 탭은 메인(정보 보기) skillID에 딸린다.
 * 메인을 바꾸면 그 메인의 목록이 보이고, 다른 메인의 목록은 남아 있다가 다시 열면 함께 열린다.
 * 앱을 다시 켜도 유지되도록 localStorage에 둔다(UI 상태라 DB에 넣지 않는다).
 * 설계: apps/electron/docs/REQUESTS/skill-compare-panel.md
 */

export type CompareEntry = { tabs: string[]; active: string; collapsed: boolean }
/** order: 최근에 쓴 메인 skillID가 앞. */
export type CompareState = { order: string[]; entries: Record<string, CompareEntry> }

export const COMPARE_STORAGE_KEY = 'maple-insight-skill-compare'
export const MAX_COMPARE_MAINS = 50

export const emptyCompare = (): CompareState => ({ order: [], entries: {} })

function touch(state: CompareState, main: string, entry: CompareEntry | undefined): CompareState {
  const entries = { ...state.entries }
  let order = state.order.filter((id) => id !== main)
  if (entry) {
    entries[main] = entry
    order = [main, ...order]
  } else delete entries[main]
  // 오래된 메인부터 버린다.
  for (const old of order.slice(MAX_COMPARE_MAINS)) delete entries[old]
  return { order: order.slice(0, MAX_COMPARE_MAINS), entries }
}

/** 비교 탭을 더한다. 이미 있으면 그 탭으로 옮기고, 메인과 같은 skillID는 무시한다. 접혀 있었으면 편다. */
export function addCompare(state: CompareState, main: string, skillId: string): CompareState {
  if (skillId === main) return state
  const entry = state.entries[main]
  const tabs = entry?.tabs.includes(skillId) ? entry.tabs : [...(entry?.tabs ?? []), skillId]
  return touch(state, main, { tabs, active: skillId, collapsed: false })
}

/** 비교 탭을 닫는다. 선택 탭이면 옆 탭(오른쪽, 없으면 왼쪽)을 고르고, 마지막 탭이면 목록을 지운다. */
export function closeCompare(state: CompareState, main: string, skillId: string): CompareState {
  const entry = state.entries[main]
  if (!entry?.tabs.includes(skillId)) return state
  const index = entry.tabs.indexOf(skillId)
  const tabs = entry.tabs.filter((id) => id !== skillId)
  if (!tabs.length) return touch(state, main, undefined)
  const active = entry.active === skillId ? tabs[Math.min(index, tabs.length - 1)] : entry.active
  return touch(state, main, { ...entry, tabs, active })
}

export function activateCompare(state: CompareState, main: string, skillId: string): CompareState {
  const entry = state.entries[main]
  if (!entry?.tabs.includes(skillId) || entry.active === skillId) return state
  return touch(state, main, { ...entry, active: skillId })
}

export function collapseCompare(
  state: CompareState,
  main: string,
  collapsed: boolean
): CompareState {
  const entry = state.entries[main]
  if (!entry || entry.collapsed === collapsed) return state
  return touch(state, main, { ...entry, collapsed })
}

/** 저장된 값을 읽는다. 형식이 맞지 않는 항목은 버린다. */
export function parseCompare(raw: string | null): CompareState {
  try {
    const value = JSON.parse(raw ?? '') as Partial<CompareState>
    const state = emptyCompare()
    for (const main of Array.isArray(value.order) ? value.order : []) {
      const entry = value.entries?.[main]
      const tabs = Array.isArray(entry?.tabs)
        ? entry.tabs.filter(
            (id): id is string => typeof id === 'string' && /^\d+$/.test(id) && id !== main
          )
        : []
      if (typeof main !== 'string' || !/^\d+$/.test(main) || !tabs.length || state.entries[main])
        continue
      state.order.push(main)
      state.entries[main] = {
        tabs: [...new Set(tabs)],
        active: tabs.includes(entry!.active) ? entry!.active : tabs[0],
        collapsed: entry!.collapsed === true
      }
    }
    state.order = state.order.slice(0, MAX_COMPARE_MAINS)
    return state
  } catch {
    return emptyCompare()
  }
}

function read(): CompareState {
  if (typeof localStorage === 'undefined') return emptyCompare()
  return parseCompare(localStorage.getItem(COMPARE_STORAGE_KEY))
}

export type SkillCompare = ReturnType<typeof useSkillCompare>

export function useSkillCompare() {
  const [state, setState] = useState(read)
  const update = useCallback((change: (state: CompareState) => CompareState) => {
    setState((current) => {
      const next = change(current)
      if (next !== current && typeof localStorage !== 'undefined')
        localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }, [])
  // 상태가 바뀔 때만 새 객체: 정보 보기 컨텍스트와 메모한 표 행이 불필요하게 다시 그려지지 않게.
  return useMemo(
    () => ({
      entry: (main?: string) => (main ? state.entries[main] : undefined),
      add: (main: string, skillId: string) => update((s) => addCompare(s, main, skillId)),
      close: (main: string, skillId: string) => update((s) => closeCompare(s, main, skillId)),
      activate: (main: string, skillId: string) => update((s) => activateCompare(s, main, skillId)),
      collapse: (main: string, collapsed: boolean) =>
        update((s) => collapseCompare(s, main, collapsed))
    }),
    [state, update]
  )
}
