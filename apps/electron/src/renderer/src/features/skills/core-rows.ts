import type { BondMark } from './bond-model'

/**
 * 6차 마스터리 코어 한 행(사용자 결정 2026-12-23). 인게임처럼 코어 하나를 「윈드 커터 VI / 기가 크래시 VI」 한 행으로 보이고,
 * 펼치면 아래에 지금의 세부 스킬 행(띠·부속·사본)이 나온다.
 */
export type CoreRow = {
  /** 결합 key(sixth:<job>:<대표>) */
  key: string
  /** 코어 이름(마스터리 문서의 제목 줄, 5차는 「쉐도우 배트/래버너스 배트 강화」) */
  title: string
  /** 차수 칸 표시: 「6차 · 마스터리 코어」 · 「5차 · 강화 코어」 */
  label: string
  /** 코어에 든 행 skillID(목록 순서: 대표 → 부속 → 구성 → 사본) */
  memberIds: string[]
  /** 구성 스킬 수(같은 이름 사본 행 뺌) */
  skillCount: number
  /** 합성 아이콘 skillID(조각 순서). 결합의 icons(아이콘 문서), 없으면 제목 줄의 이름 순서(최대 6, 못 찾으면 구성 순서로 채움) */
  iconIds: string[]
}

/** inCore: 펼친 코어 안의 행(last: 그 코어의 마지막 행). 표가 들여쓰기 · 안내선으로 묶음 범위를 보인다 */
export type TableItem<T> =
  | { type: 'core'; core: CoreRow; open: boolean }
  | { type: 'skill'; skill: T; inCore?: 'mid' | 'last' }

export const CORE_PREFIX = '마스터리 · '
export const SKILL_CORE_PREFIX = '스킬 코어 · '
export const coreSelection = (key: string) => 'core:' + key

const plain = (name: string) => name.replace(/\s+/g, '')

/**
 * 코어 행으로 접는 결합과 그 제목·표시. 6차 마스터리(core가 「마스터리 · 」로 시작)와
 * 구성이 둘 이상인 5차 강화 코어(사용자 2026-12-24, 제목은 「/」 앞뒤 공백 없이: 쉐도우 배트/래버너스 배트 강화).
 */
function coreOf(bond: BondMark['bond'] | undefined): { title: string; label: string } | undefined {
  if (bond?.core?.startsWith(CORE_PREFIX))
    return { title: bond.core.slice(CORE_PREFIX.length), label: '6차 · 마스터리 코어' }
  // 6차 스킬 코어 묶음(사용자 문서 sixth/md/skill-core.md, 에반 드래곤 소어/버티컬 피니셔)
  if (bond?.core?.startsWith(SKILL_CORE_PREFIX))
    return {
      title: bond.core.slice(SKILL_CORE_PREFIX.length),
      // 5차는 함께 배우는 스킬 묶음(fifth/skill-core.ts linkedGroups: 크리스탈 이그니션 ← 리액션:스펙트럼)
      label: bond.tier === 'fifth' ? '5차 · 스킬 코어' : '6차 · 스킬 코어'
    }
  if (bond?.tier === 'fifth' && bond.core && bond.members.length > 1)
    return { title: bond.core.replace(/\s*\/\s*/g, '/'), label: '5차 · 강화 코어' }
  return undefined
}

/**
 * 결합 순서로 놓인 행을 코어 행과 스킬 행으로 바꾼다.
 * 코어 결합(coreOf)에 든 행은 코어 행 아래로 모이고, 닫힌 코어의 행은 빠진다.
 * forceOpen(검색 중)이면 모든 코어를 펼친다.
 */
export function coreItems<T>(
  rows: readonly T[],
  idOf: (row: T) => string,
  marks: Map<string, BondMark>,
  open: ReadonlySet<string>,
  forceOpen = false
): TableItem<T>[] {
  const items: TableItem<T>[] = []
  const cores = new Map<string, { core: CoreRow; rows: T[] }>()
  for (const row of rows) {
    const bond = marks.get(idOf(row))?.bond
    const kind = coreOf(bond)
    if (!bond || !kind) {
      items.push({ type: 'skill', skill: row })
      continue
    }
    let entry = cores.get(bond.key)
    if (!entry) {
      const { title, label } = kind
      // 5차 강화 코어 제목은 「A/B 강화」라 이름 대응 없이 구성 순서로 놓는다.
      const named = (
        bond.tier === 'fifth' || label.endsWith('스킬 코어') ? [] : title.split(/\s*\/\s*/)
      )
        .map((name) => bond.members.find((m) => plain(m.skillName) === plain(name))?.skillId)
        .filter((id): id is string => !!id)
      // 합성 아이콘 수 = 제목 줄의 이름 수(최대 6: \ · Y · X · 5·6조각, CoreIcon.tsx)
      const iconIds = bond.icons?.length
        ? bond.icons.slice(0, 6)
        : [...new Set([...named, ...bond.members.map((m) => m.skillId)])].slice(
            0,
            Math.min(6, Math.max(1, title.split('/').length))
          )
      entry = {
        core: { key: bond.key, title, label, memberIds: [], skillCount: 0, iconIds },
        rows: []
      }
      cores.set(bond.key, entry)
      items.push({ type: 'core', core: entry.core, open: forceOpen || open.has(bond.key) })
    }
    entry.core.memberIds.push(idOf(row))
    // 사본 · 부속 · 관계 스킬(레벨 공유 허/실)은 구성 수에 넣지 않는다(부속을 펼쳐도 수가 그대로).
    const mark = marks.get(idOf(row))
    if (!mark?.copyOf && !mark?.link && !mark?.part) entry.core.skillCount += 1
    entry.rows.push(row)
  }
  return items.flatMap((item) =>
    item.type === 'core' && item.open
      ? [
          item,
          ...(cores.get(item.core.key)?.rows ?? []).map((skill, i, all) => ({
            type: 'skill' as const,
            skill,
            inCore: i === all.length - 1 ? ('last' as const) : ('mid' as const)
          }))
        ]
      : [item]
  )
}
