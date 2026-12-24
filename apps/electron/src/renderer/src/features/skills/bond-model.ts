import { useEffect, useState } from 'react'

import type { SixthPart, SkillBond, SkillBondData, SkillLink } from '../../../../shared/skill-bonds'

/** 한 행의 결합 띠. first·last는 정렬 뒤 이어진 결합 구간의 처음·끝(띠 위아래 여백). */
/** part: 조건부 부속 행(주황 띠). tone: 첫째 띠 색(대표 녹색 → 부속 주황 → 구성 연두). copyOf: 같은 이름 invisible 사본이면 원본 skillID */
export type BondMark = {
  bond: SkillBond
  rep: boolean
  first: boolean
  last: boolean
  part: boolean
  tone?: 'rep' | 'part' | 'member'
  copyOf?: string
  /** 짝 스킬과의 관계(레벨 공유 · 전환 트리거): 접지 않는 행, 스킬명 옆에 표시 */
  link?: SkillBond['members'][number]['link']
}

/** 같은 이름 묶음: visible = 사본을 가진 원본, invisible = 원본 바로 아래 들여 쓴 invisible 사본 행 */
export type CopyMark = { kind: 'visible' | 'invisible'; first: boolean; last: boolean }

export type OrderOptions<T> = { nameOf: (row: T) => string; invisibleOf: (row: T) => boolean }

const sameName = (name: string) => name.replace(/\s+/g, '')

const toneOf = (m: BondMark): BondMark['tone'] =>
  m.part ? 'part' : m.rep && m.bond.kind !== 'link' ? 'rep' : 'member'

/**
 * 같은 이름의 invisible True 행을 invisible False 원본 바로 아래로 옮긴다(invisible 숨기기로 사라지는 행이 무엇의 사본인지 보이게).
 * 사본은 원본의 띠를 잇고(대표의 사본은 구성 색), 표에서 스킬명을 들여 쓴다(CopyMark). 띠의 처음·끝은 옮긴 뒤 다시 정한다.
 */
function groupCopies<T>(
  rows: T[],
  idOf: (row: T) => string,
  marks: Map<string, BondMark>,
  { nameOf, invisibleOf }: OrderOptions<T>
): { rows: T[]; marks: Map<string, BondMark>; copies: Map<string, CopyMark> } {
  const byName = new Map<string, T[]>()
  for (const r of rows) {
    const n = sameName(nameOf(r))
    byName.set(n, [...(byName.get(n) ?? []), r])
  }
  const placed = new Set<string>()
  const out: T[] = []
  const copies = new Map<string, CopyMark>()
  for (const row of rows) {
    const id = idOf(row)
    if (placed.has(id)) continue
    const same = byName.get(sameName(nameOf(row))) ?? []
    // 원본: invisible False 행, 없으면 조건부 부속(invisible True여도 보이는 행, 신궁 인핸스 스나이핑 VI).
    const isOwner = (r: T) => !invisibleOf(r) || !!marks.get(idOf(r))?.part
    const owner = same.find((r) => !invisibleOf(r)) ?? same.find(isOwner)
    // 원본이 따로 있는 사본은 원본 자리에서 놓는다.
    if (owner && owner !== row && !placed.has(idOf(owner)) && !marks.get(id)?.part) continue
    placed.add(id)
    out.push(row)
    if (owner !== row) continue
    // 같은 이름 부속(변형: 소드 오브 버닝 소울 고정 상태)은 사본으로 모으지 않는다.
    const kin = same.filter(
      (r) => r !== row && invisibleOf(r) && !placed.has(idOf(r)) && !marks.get(idOf(r))?.part
    )
    if (!kin.length) continue
    copies.set(id, { kind: 'visible', first: true, last: false })
    const ownerMark = marks.get(id)
    kin.forEach((r, i) => {
      const rid = idOf(r)
      placed.add(rid)
      out.push(r)
      copies.set(rid, { kind: 'invisible', first: false, last: i === kin.length - 1 })
      // 사본은 대표의 사본이어도 대표가 아니므로 구성 색(옅은 녹색), 부속의 사본은 주황을 잇는다.
      if (ownerMark)
        marks.set(rid, {
          ...ownerMark,
          rep: false,
          part: false,
          tone: ownerMark.tone === 'part' ? 'part' : 'member',
          copyOf: id
        })
    })
  }
  out.forEach((r, i) => {
    const m = marks.get(idOf(r))
    if (!m) return
    const prev = i > 0 ? marks.get(idOf(out[i - 1])) : undefined
    const next = i < out.length - 1 ? marks.get(idOf(out[i + 1])) : undefined
    marks.set(idOf(r), { ...m, first: prev?.bond !== m.bond, last: next?.bond !== m.bond })
  })
  return { rows: out, marks, copies }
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
  bonds: readonly SkillBond[],
  options?: OrderOptions<T>
): { rows: T[]; marks: Map<string, BondMark>; copies: Map<string, CopyMark> } {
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
        const member = bond.members.find((m) => m.skillId === s)
        const part = !member?.link && (bond.kind === 'part' || !!member?.part)
        const m = { bond, rep: i === 0, first: i === 0, last: i === run.length - 1, part }
        marks.set(s, { ...m, tone: toneOf(m), ...(member?.link ? { link: member.link } : {}) })
      })
      continue
    }
    // 대표가 뒤에 있으면 대표 자리에서 함께 놓는다.
    if (bond && rep && byId.has(rep)) continue
    placed.add(id)
    out.push(row)
    if (bond) {
      const member = bond.members.find((m) => m.skillId === id)
      const part = !member?.link && (bond.kind === 'part' || !!member?.part)
      marks.set(id, {
        bond,
        rep: false,
        first: true,
        last: true,
        part,
        tone: part ? 'part' : 'member',
        ...(member?.link ? { link: member.link } : {})
      })
    }
  }
  return options ? groupCopies(out, idOf, marks, options) : { rows: out, marks, copies: new Map() }
}

/** 띠 툴팁: 「결합 · 대표 발할라 VI · 구성 2개 · 추론」 */
export function bondTitle({ bond, rep, part, copyOf, link }: BondMark): string {
  if (copyOf) {
    const owner = bond.members.find((m) => m.skillId === copyOf)
    return `${owner?.skillName ?? copyOf}의 invisible 사본 · invisible 숨기기로 숨겨짐`
  }
  if (link) return linkTitle(link)
  if (bond.kind === 'link')
    return `${bond.members[0].skillName} · 관계 스킬 ${bond.members.length - 1}개(레벨 공유 · 전환 트리거)`
  if (part && bond.kind !== 'part')
    return `${bond.members[0].skillName}의 부속 · 조건부로 인게임에 보이거나 함께 배우는 스킬`
  if (bond.kind === 'part')
    return rep
      ? `${bond.members[0].skillName} · 부속 ${bond.members.length - 1}개(조건부로 인게임에 보임)`
      : `${bond.members[0].skillName}의 부속 · 조건부로 인게임에 보이거나 함께 배우는 스킬`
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

const cache = new Map<string, SkillBondData>()
/** 코어 배정처럼 DB가 바뀌면 다음에 다시 읽도록 캐시를 비운다(모든 버전: 배정은 버전 구간 없이 들어간다). */
export function clearSkillBondCache() {
  cache.clear()
}
const empty: SkillBondData = { bonds: [], fifthCores: [], jobCores: {}, sixthParts: [] }

/** 버전의 결합과 직업별 코어(버전마다 앱 실행 중 한 번 읽는다, 메카닉 리마스터처럼 버전마다 다르다). 못 읽으면 비어 있다. */
export function useSkillBondData(version: string): SkillBondData {
  const [loaded, setLoaded] = useState<{ version: string; data: SkillBondData } | null>(null)
  useEffect(() => {
    if (!version || cache.has(version)) return
    let active = true
    void window.api.listSkillBonds(version).then(
      (result) => {
        cache.set(version, result)
        if (active) setLoaded({ version, data: result })
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [version])
  return cache.get(version) ?? (loaded?.version === version ? loaded.data : empty)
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
    if (host) {
      // 부속은 부모 바로 아래(부모의 앞선 부속 뒤)에 놓는다: 오라 블레이드 VI → 파이널 블레이드 → 퓨리어스 엣지.
      let at = host.members.findIndex((m) => m.skillId === p.parent) + 1
      while (at < host.members.length && host.members[at].part) at++
      host.members.splice(at, 0, ...shown)
    } else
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

/** 관계 표시 툴팁: 「토파류 : 지와 스킬 레벨 공유」 · 「절개의 형태를 바꾸는 전환 트리거」 */
export function linkTitle(link: NonNullable<BondMark['link']>): string {
  return link.kind === 'level'
    ? `${link.partnerName}와(과) 스킬 레벨 공유 · 따로 쓰는 스킬`
    : `${link.partnerName}의 형태를 바꾸는 전환 트리거`
}

/**
 * 스킬 사이 관계(레벨 공유 · 전환 트리거)를 결합에 넣는다. 부속과 달리 접지 않는다.
 * 관계 스킬은 짝 바로 아래(짝의 부속 · 앞선 관계 스킬 뒤)에 놓고, 다른 결합에 있으면 그 자리에서 뺀다
 * (호영 토파류 : 허/실 VI는 마스터리 코어 구성이 아니라 토파류 : 지 VI의 레벨 공유).
 * 짝이 결합에 없으면 짝 → 관계 스킬의 link 결합을 만든다.
 */
export function withLinks(bonds: SkillBond[], links: readonly SkillLink[]): SkillBond[] {
  if (!links.length) return bonds
  const linked = new Set(links.map((l) => l.skillId))
  // 다른 결합 안의 관계 스킬은 바로 뒤 제 부속과 함께 뺀다(관계 스킬 아래로 옮긴다).
  const moved = new Map<string, SkillBond['members']>()
  const out = bonds
    .map((b) => {
      const members: SkillBond['members'] = []
      let carrier: string | undefined
      b.members.forEach((m, i) => {
        if (i > 0 && linked.has(m.skillId)) {
          carrier = m.skillId
          moved.set(carrier, [])
        } else if (carrier && m.part) moved.get(carrier)?.push(m)
        else {
          carrier = undefined
          members.push(m)
        }
      })
      return { ...b, members }
    })
    .filter((b) => b.members.length > 1 || b.kind === 'part' || !linked.has(b.members[0].skillId))
  for (const l of links) {
    const member = {
      skillId: l.skillId,
      skillName: l.skillName,
      jobId: '',
      link: { kind: l.kind, partnerName: l.partnerName }
    }
    // 관계 스킬이 제 부속을 가지면(멸화염 : 허/실 VI의 천지만물 강화형) 부속도 함께 옮긴다.
    const own = out.findIndex((b) => b.kind === 'part' && b.members[0].skillId === l.skillId)
    const carried = [
      ...(moved.get(l.skillId) ?? []),
      ...(own >= 0 ? out.splice(own, 1)[0].members.slice(1) : [])
    ]
    const host = out.find((b) => b.members.some((m) => m.skillId === l.partnerId))
    if (host) {
      let at = host.members.findIndex((m) => m.skillId === l.partnerId) + 1
      while (at < host.members.length && (host.members[at].part || host.members[at].link)) at++
      host.members.splice(at, 0, member, ...carried)
    } else
      out.push({
        key: 'link:' + l.partnerId,
        tier: 'sixth',
        job: l.job,
        jobName: '',
        status: 'confirmed',
        kind: 'link',
        members: [{ skillId: l.partnerId, skillName: l.partnerName, jobId: '' }, member, ...carried]
      })
  }
  return out
}

/**
 * invisible이어도 늘 보일 6차 skillID: 보이는 부속, 스킬 코어로 올린 부모.
 * 부모와 이름이 같은 부속은 같은 이름 사본(「└」 행)이라 고정하지 않는다: invisible 숨기기로 숨는다.
 */
export function partPinned(parts: SixthPart[]): string[] {
  return parts.flatMap((p) => [
    ...(p.promoted ? [p.parent] : []),
    ...p.members
      .filter((m) => m.show && (m.variant || sameName(m.skillName) !== sameName(p.parentName)))
      .map((m) => m.skillId)
  ])
}

/** 결합 목록. 못 읽으면 띠 없이 보인다. */
export function useSkillBonds(version: string): SkillBond[] {
  return useSkillBondData(version).bonds
}
