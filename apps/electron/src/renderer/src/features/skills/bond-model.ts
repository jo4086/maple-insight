import { useEffect, useState } from 'react'

import type { SkillBond } from '../../../../shared/skill-bonds'

/** 한 행의 결합 띠. first·last는 정렬 뒤 이어진 결합 구간의 처음·끝(띠 위아래 여백). */
export type BondMark = { bond: SkillBond; rep: boolean; first: boolean; last: boolean }

/**
 * 결합 대표 아래 구성이 연달아 오도록 행을 다시 놓고, 행마다 띠 표시를 만든다.
 * - 대표가 목록에 있으면 대표 자리에 대표 → 구성(결합 순서) 순으로 모은다.
 * - 대표가 목록에 없으면(필터·검색으로 빠짐) 구성은 제자리에 두고 띠만 붙인다.
 * - 같은 skillID가 여러 결합에 있으면(5차 강화 코어 공용) 먼저 나온 결합을 따른다.
 */
export function orderByBonds<T>(
  rows: readonly T[],
  idOf: (row: T) => string,
  bonds: readonly SkillBond[]
): { rows: T[]; marks: Map<string, BondMark> } {
  const byId = new Map(rows.map((r) => [idOf(r), r]))
  const bondOf = new Map<string, SkillBond>()
  for (const b of bonds)
    for (const m of b.members) if (!bondOf.has(m.skillId)) bondOf.set(m.skillId, b)
  const placed = new Set<string>()
  const out: T[] = []
  const marks = new Map<string, BondMark>()
  for (const row of rows) {
    const id = idOf(row)
    if (placed.has(id)) continue
    const bond = bondOf.get(id)
    const rep = bond?.members[0].skillId
    if (bond && rep === id) {
      const run = bond.members
        .map((m) => m.skillId)
        .filter((s) => byId.has(s) && !placed.has(s) && bondOf.get(s) === bond)
      run.forEach((s, i) => {
        placed.add(s)
        out.push(byId.get(s) as T)
        marks.set(s, { bond, rep: i === 0, first: i === 0, last: i === run.length - 1 })
      })
      continue
    }
    // 대표가 뒤에 있으면 대표 자리에서 함께 놓는다.
    if (bond && rep && byId.has(rep)) continue
    placed.add(id)
    out.push(row)
    if (bond) marks.set(id, { bond, rep: false, first: true, last: true })
  }
  return { rows: out, marks }
}

/** 띠 툴팁: 「결합 · 대표 발할라 VI · 구성 2개 · 추론」 */
export function bondTitle({ bond, rep }: BondMark): string {
  const status =
    bond.status === 'confirmed' ? '확정' : bond.status === 'rep_pending' ? '추론, 대표 미정' : '추론'
  return (
    `결합${rep ? ' 대표' : ''} · 대표 ${bond.members[0].skillName} · 구성 ${bond.members.length - 1}개 · ${status}` +
    (bond.tier === 'fifth' ? ' · ' + bond.jobName : '') +
    (bond.core ? ' · 코어 「' + bond.core + '」' : '')
  )
}

let cache: SkillBond[] | null = null

/** 결합 목록(앱 실행 중 한 번 읽는다). 못 읽으면 띠 없이 보인다. */
export function useSkillBonds(): SkillBond[] {
  const [bonds, setBonds] = useState<SkillBond[]>(cache ?? [])
  useEffect(() => {
    if (cache) return
    let active = true
    void window.api.listSkillBonds().then(
      (result) => {
        cache = result
        if (active) setBonds(result)
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [])
  return bonds
}
