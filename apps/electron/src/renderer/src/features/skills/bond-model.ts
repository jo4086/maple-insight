import { useEffect, useState } from 'react'

import type { SixthPart, SkillBond, SkillBondData } from '../../../../shared/skill-bonds'

/** 한 행의 결합 띠. first·last는 정렬 뒤 이어진 결합 구간의 처음·끝(띠 위아래 여백). */
/** part: 조건부 부속 행(주황 띠) */
export type BondMark = {
  bond: SkillBond
  rep: boolean
  first: boolean
  last: boolean
  part: boolean
}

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
        const part = bond.kind === 'part' || !!bond.members.find((m) => m.skillId === s)?.part
        marks.set(s, { bond, rep: i === 0, first: i === 0, last: i === run.length - 1, part })
      })
      continue
    }
    // 대표가 뒤에 있으면 대표 자리에서 함께 놓는다.
    if (bond && rep && byId.has(rep)) continue
    placed.add(id)
    out.push(row)
    if (bond)
      marks.set(id, {
        bond,
        rep: false,
        first: true,
        last: true,
        part: bond.kind === 'part' || !!bond.members.find((m) => m.skillId === id)?.part
      })
  }
  return { rows: out, marks }
}

/** 띠 툴팁: 「결합 · 대표 발할라 VI · 구성 2개 · 추론」 */
export function bondTitle({ bond, rep, part }: BondMark): string {
  if (part && bond.kind !== 'part')
    return `${bond.members[0].skillName}의 부속 · invisible이지만 조건부로 인게임에 보임`
  if (bond.kind === 'part')
    return rep
      ? `6차 스킬 코어 · 부속 ${bond.members.length - 1}개(조건부로 인게임에 보임)`
      : `${bond.members[0].skillName}의 부속 · invisible이지만 조건부로 인게임에 보임`
  const status =
    bond.status === 'confirmed'
      ? '확정'
      : bond.status === 'rep_pending'
        ? '추론, 대표 미정'
        : '추론'
  return (
    `결합${rep ? ' 대표' : ''} · 대표 ${bond.members[0].skillName} · 구성 ${bond.members.length - 1}개 · ${status}` +
    (bond.tier === 'fifth' ? ' · ' + bond.jobName : '') +
    (bond.core ? ' · 코어 「' + bond.core + '」' : '')
  )
}

let cache: SkillBondData | null = null
const empty: SkillBondData = { bonds: [], fifthCores: [], jobCores: {}, sixthParts: [] }

/** 결합과 직업별 5차 강화 코어(앱 실행 중 한 번 읽는다). 못 읽으면 비어 있다. */
export function useSkillBondData(): SkillBondData {
  const [data, setData] = useState<SkillBondData>(cache ?? empty)
  useEffect(() => {
    if (cache) return
    let active = true
    void window.api.listSkillBonds().then(
      (result) => {
        cache = result
        if (active) setData(result)
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [])
  return data
}

/**
 * 6차 부속(조건부로 보이는 invisible 스킬)을 결합에 넣는다.
 * 부모가 결합에 있으면 그 결합 끝에 부속으로 붙이고(띠는 결합색, 부속 행만 주황),
 * 없으면 부모 → 부속의 부속 결합(kind part, 주황)을 만든다.
 */
export function withParts(bonds: SkillBond[], parts: SixthPart[]): SkillBond[] {
  const out = bonds.map((b) => ({ ...b, members: [...b.members] }))
  for (const p of parts) {
    const shown = p.members
      .filter((m) => m.show)
      .map((m) => ({ skillId: m.skillId, skillName: m.skillName, jobId: '', part: true }))
    if (!shown.length) continue
    const host = out.find((b) => b.members.some((m) => m.skillId === p.parent))
    if (host) host.members.push(...shown)
    else
      out.push({
        key: 'part:' + p.parent,
        tier: 'sixth',
        job: p.job,
        jobName: p.jobName,
        status: 'inferred',
        kind: 'part',
        members: [{ skillId: p.parent, skillName: p.parentName, jobId: '' }, ...shown]
      })
  }
  return out
}

/** invisible이어도 늘 보일 6차 skillID: 보이는 부속, 스킬 코어로 올린 부모 */
export function partPinned(parts: SixthPart[]): string[] {
  return parts.flatMap((p) => [
    ...(p.promoted ? [p.parent] : []),
    ...p.members.filter((m) => m.show).map((m) => m.skillId)
  ])
}

/** 결합 목록. 못 읽으면 띠 없이 보인다. */
export function useSkillBonds(): SkillBond[] {
  return useSkillBondData().bonds
}
