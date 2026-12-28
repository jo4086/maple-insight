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
export type SkillStatEntry = { type: SkillType; attack: boolean; pieces: StatPiece[] }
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
