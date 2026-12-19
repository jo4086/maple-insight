import { formatSkillNumber, skillVariableValue } from '../../../../shared/skill-formula'
import type { LinkSkill, LinkSkillMember } from '../../../../shared/skill-groups'

/** 링크 스킬 하나를 화면용으로 정리한다. 더미(GMS 값 포함)는 뺀다. */
export function linkView(link: LinkSkill) {
  const live = link.members.filter((m) => m.role !== 'dummy')
  const owners = live.filter((m) => m.role === 'owner')
  // 링크용: 합산(merged)이 있으면 그것, 없으면 넘겨받는 쪽(receiver).
  const use = live.find((m) => m.role === 'merged') ?? live.find((m) => m.role === 'receiver')
  const merged = use?.role === 'merged'
  const holder = merged ? link.job.replace(/ 직업군$/, '') : link.job
  const ids: { member: LinkSkillMember; tag: string }[] = [
    ...owners.map((m) => ({ member: m, tag: m.variant ?? link.job })),
    ...live
      .filter((m) => m.role !== 'owner')
      .map((m) => ({ member: m, tag: m.variant ? '링크용 · ' + m.variant : '링크용' }))
  ]
  return {
    link,
    use,
    owners,
    /** 표의 소지 직업: 합산 링크는 「모험가 전사」「시그너스」처럼 묶음 이름 */
    holder,
    /** 패널의 소유 직업: 변형이 있으면 변형(히어로, 팔라딘 …) */
    ownerJobs: owners.some((m) => m.variant)
      ? owners.map((m) => m.variant ?? link.job)
      : [link.job],
    ids
  }
}
export type LinkView = ReturnType<typeof linkView>

/**
 * 본인용 설명 끝의 `#c7레벨 : 모험가 전사 직업군은 영구적으로 데미지 증가` 줄.
 * level부터 target 전용 추가 효과가 붙는다.
 */
export function exclusiveRule(desc: string) {
  const m = /#c(\d+)레벨\s*:\s*([^#\\]+)/.exec(desc)
  if (!m) return undefined
  const text = m[2].trim()
  const target = /^(.+?)(?:은|는)\s/.exec(text)?.[1] ?? text
  return {
    level: Number(m[1]),
    target: target.replace(/ 직업군$/, ''),
    /** 설명에 그대로 붙일 원문 줄(`#c…`). */
    line: m[0].replace(/[#\\]+$/, '')
  }
}

const EFFECT_KEYS = ['damR', 'padX', 'madX', 'strX', 'dexX', 'intX', 'lukX'] as const

/**
 * 그 레벨에서 본인용 공식이 링크용보다 더 주는 값(전용 추가 효과).
 * 같은 값을 주는 항목은 한 줄로 합친다(공격력과 마력, 올스탯).
 */
export function exclusiveEffects(
  owner: ReadonlyMap<string, string>,
  use: ReadonlyMap<string, string>,
  level: number
): string[] {
  const extra = new Map<string, number>()
  for (const key of EFFECT_KEYS) {
    if (!owner.has(key)) continue
    const diff =
      (skillVariableValue(key, owner, level) ?? 0) -
      (use.has(key) ? (skillVariableValue(key, use, level) ?? 0) : 0)
    if (diff > 1e-9) extra.set(key, diff)
  }
  const lines: string[] = []
  const same = (...keys: string[]) =>
    keys.every((k) => extra.has(k) && extra.get(k) === extra.get(keys[0]))
  if (extra.has('damR')) lines.push('데미지 ' + formatSkillNumber(extra.get('damR')!) + '% 증가')
  if (same('padX', 'madX'))
    lines.push('공격력과 마력 ' + formatSkillNumber(extra.get('padX')!) + ' 증가')
  else {
    if (extra.has('padX')) lines.push('공격력 ' + formatSkillNumber(extra.get('padX')!) + ' 증가')
    if (extra.has('madX')) lines.push('마력 ' + formatSkillNumber(extra.get('madX')!) + ' 증가')
  }
  const stats = ['strX', 'dexX', 'intX', 'lukX']
  const names: Record<string, string> = { strX: '힘', dexX: '민첩', intX: '지력', lukX: '운' }
  if (same(...stats))
    lines.push('힘, 민첩, 지력, 운 ' + formatSkillNumber(extra.get('strX')!) + ' 증가')
  else
    for (const k of stats)
      if (extra.has(k)) lines.push(names[k] + ' ' + formatSkillNumber(extra.get(k)!) + ' 증가')
  return lines
}

/** 설명에서 본인용 전용 효과 줄(`#c7레벨 : …`)을 뺀다. 소유자·링크 설명이 같은지 비교할 때 쓴다. */
export function withoutRule(desc: string) {
  return desc.replace(/#c\d+레벨\s*:[^#]*#?/, '').replace(/(\\n|\s)+$/, '')
}
