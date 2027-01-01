import { evaluateSkillFormula } from './skill-formula'
import { statPhrases, type StatId } from './skill-stat-phrases'

export type StatRequest = { version: string; skillIds: string[] }
export type StatPiece = {
  text: string
  phrase: string
  key: string
  formula: string
  value: number | null
  category: '상시' | '스택' | '조건부' | '버프' | '스킬 종속' | '확인 필요'
  stat: StatId | null
}
/** 코스트(MP·HP·포스 등 소비)가 있으면 액티브, 액티브이면서 「[패시브 효과」가 있으면 혼합(사용자 규칙 2026-12-28). */
export type SkillType = '패시브' | '액티브' | '혼합'
export type SkillStatEntry = {
  type: SkillType
  attack: boolean
  pieces: StatPiece[]
  /** 쓸만한 컴뱃 오더스로 마스터 레벨에 더한 레벨(shared/combat-orders). 값은 이 레벨로 계산한다. */
  bonus?: number
}
export type StatSheet = Record<string, SkillStatEntry>

/** 소비 키: mpCon, hpCon, hpRCon, forceCon, soulmpCon, iceGageCon, bulletConsume 등 */
const COST = /(?:Con|Consume)$/

export function skillType(
  h: string,
  common: ReadonlyMap<string, string>
): Pick<SkillStatEntry, 'type' | 'attack'> {
  const cost = [...common.keys()].some((k) => COST.test(k))
  const type = !cost ? '패시브' : h.includes('[패시브 효과') ? '혼합' : '액티브'
  // 「#damage%의 데미지로 … 공격」처럼 스킬 자체가 때리는 문장이 있으면 공격 스킬이다.
  return { type, attack: common.has('damage') && /#damage\b/.test(h) && h.includes('데미지로') }
}

function classify(
  text: string,
  key: string,
  passive: boolean,
  active: boolean,
  attack: boolean
): StatPiece['category'] {
  if (passive || text.includes('영구')) return '상시'
  // 「레벨당 최대 HP」는 캐릭터 레벨에 비례하는 상시 효과라 마스터 레벨 값이 최종값이 아니다.
  if (text.includes('레벨당')) return '확인 필요'
  if (/당 |마다|카운터/.test(text)) return '스택'
  const context = text.replace(/(?:보스|일반) 몬스터 공격 시 데미지/g, '')
  if (/공격 시|할 때|경우|상태의 적|이상 시/.test(context)) return '조건부'
  if (key.startsWith('indie') || /#\w+초 동안/.test(text)) return '버프'
  // 공격 스킬 문장 안의 스탯(인사이징 「일반 몬스터 공격 시 데미지」)은 그 스킬에만 붙는다.
  if (active) return attack ? '스킬 종속' : '확인 필요'
  return '상시'
}

export function extractStats(
  h: string,
  common: ReadonlyMap<string, string>,
  maxLevel: number
): StatPiece[] {
  const { type, attack } = skillType(h, common)
  const active = type !== '패시브' || ['time', 'cooltime'].some((k) => common.has(k))
  const pieces: StatPiece[] = []
  // 실제 키를 먼저 보호한다. 색상 #c와 #cr, #cooltime 등을 구별한다.
  const protectedText = h.replace(/#(\w+)/g, (token, key) =>
    common.has(key) ? '@{' + key + '}' : token
  )
  let passive = false
  for (const part of protectedText.split(/(\[패시브 효과|\])|\\n|[\n,.]|#c|#/)) {
    if (!part) continue
    if (part === '[패시브 효과' || part === ']') {
      passive = part !== ']'
      continue
    }
    const text = part
      .replace(/@\{(\w+)\}/g, '#$1')
      .trim()
      .replace(/^:\s*/, '')
    let start = 0
    for (const match of text.matchAll(/#(\w+)(%p|%)?/g)) {
      const key = match[1]
      const formula = common.get(key)
      if (formula === undefined) continue
      const end = match.index + match[0].length
      const suffix = text.slice(end)
      const ignore = suffix.match(/^ (?:추가 )?무시/)?.[0] ?? ''
      const phrase = (text.slice(start, match.index) + '#' + (match[2] ?? '') + ignore)
        .trim()
        .replace(/\s+/g, ' ')
      start = end
      const stat = /^\s*(감소|회복|소비)/.test(suffix)
        ? null
        : (statPhrases.find(([, , pattern]) => pattern.test(phrase))?.[0] ?? null)
      pieces.push({
        text,
        phrase,
        key,
        formula,
        value: evaluateSkillFormula(formula, maxLevel) ?? null,
        category: classify(text, key, passive, active, attack),
        stat
      })
    }
  }
  return pieces
}

const NUMERAL = /\s*(?:Ⅰ|Ⅱ|Ⅲ|Ⅳ|I{1,3}|IV|l{2,3})$/

/** next가 base의 상위 단계인지(같은 이름 + 로마 숫자: 콤비네이션 트레이닝 → 콤비네이션 트레이닝Ⅱ, 인새니티 I → II). */
export function isUpgrade(base: string, next: string): boolean {
  const a = base.trim()
  const b = next.trim()
  return a !== b && NUMERAL.test(b) && a.replace(NUMERAL, '') === b.replace(NUMERAL, '')
}

/**
 * 덮어쓰기(사용자 규칙 2026-12-29): 상위 단계 스킬(reqSkill = 하위, 이름 = 하위 + 로마 숫자)이 가진 상시 스탯은
 * 하위 스킬의 같은 스탯을 대체한다. 예: 블래스터 콤비네이션 트레이닝Ⅱ의 최종 데미지가 3차 값을 덮어쓴다.
 * 하위 스킬에만 있는 스탯은 그대로 둔다. 결과: 하위 skillId → 대체된 스탯
 */
export function overwrittenStats(
  skills: readonly (SkillStatEntry & {
    skillId: string
    skillName: string
    reqSkill: string | null
  })[]
): Map<string, Set<StatId>> {
  const byId = new Map(skills.map((s) => [s.skillId, s]))
  const out = new Map<string, Set<StatId>>()
  for (const next of skills) {
    const base = next.reqSkill ? byId.get(next.reqSkill) : undefined
    if (!base || !isUpgrade(base.skillName, next.skillName)) continue
    for (const p of next.pieces)
      if (
        p.stat &&
        p.category === '상시' &&
        base.pieces.some((q) => q.stat === p.stat && q.category === '상시')
      ) {
        const set = out.get(base.skillId) ?? new Set<StatId>()
        set.add(p.stat)
        out.set(base.skillId, set)
      }
  }
  return out
}

/**
 * 직업의 상시(패시브) 스탯 합계. overwritten(덮어쓰인 하위 스킬 스탯)은 빼고 계산한다. 상시로 분류된 값만 쓴다(버프·스택·조건부·스킬 종속·확인 필요 제외).
 * - 최종 데미지: 스킬끼리 곱연산 (1+a)(1+b)…−1 (사용자 규칙 2026-12-28). 한 스킬 안의 값은 먼저 더한다
 * - 방어율 무시: 스킬끼리 곱연산 1−(1−a)(1−b)…
 * - 숙련도: 상위 스킬이 하위 값을 대체하므로 가장 큰 값
 * - 그 밖: 합
 */
export function passiveTotals(
  entries: readonly (SkillStatEntry & { skillId?: string })[],
  overwritten: ReadonlyMap<string, ReadonlySet<StatId>> = new Map()
): Partial<Record<StatId, number>> {
  const perSkill = entries.map((entry) => {
    const sums = new Map<StatId, number>()
    const gone = entry.skillId ? overwritten.get(entry.skillId) : undefined
    for (const p of entry.pieces)
      if (p.stat && p.category === '상시' && typeof p.value === 'number' && !gone?.has(p.stat))
        sums.set(p.stat, (sums.get(p.stat) ?? 0) + p.value)
    return sums
  })
  const totals: Partial<Record<StatId, number>> = {}
  const factor: Partial<Record<StatId, number>> = {}
  for (const sums of perSkill)
    for (const [stat, value] of sums) {
      if (stat === 'final-damage') factor[stat] = (factor[stat] ?? 1) * (1 + value / 100)
      else if (stat === 'ignore-defense') factor[stat] = (factor[stat] ?? 1) * (1 - value / 100)
      else if (stat === 'mastery') totals[stat] = Math.max(totals[stat] ?? 0, value)
      else totals[stat] = (totals[stat] ?? 0) + value
    }
  if (factor['final-damage'] !== undefined)
    totals['final-damage'] = (factor['final-damage'] - 1) * 100
  if (factor['ignore-defense'] !== undefined)
    totals['ignore-defense'] = (1 - factor['ignore-defense']) * 100
  for (const stat of Object.keys(totals) as StatId[])
    totals[stat] = Math.round(totals[stat]! * 100) / 100
  return totals
}
