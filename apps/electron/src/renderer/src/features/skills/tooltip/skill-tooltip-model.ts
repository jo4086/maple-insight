import { formatSkillNumber, skillVariableValue } from '../../../../../shared/skill-formula'
import type { SkillDetail } from '../../../../../shared/skill-groups'
import { highlightChangedTokens } from '../skill-level-text'
import { emphasisLikeRaw } from '../source/level-text'

/**
 * 툴팁 한 줄의 조각.
 * - text: 그대로 쓰는 글
 * - emphasis: `#c…#` 강조(인게임 주황)
 * - value: 변수 값. 비교 레벨이 있고 값이 다르면 next가 있다. 바로 뒤 단위(%, %p, 초 …)는 unit으로
 *   묶어 `245% > 275%`처럼 두 값에 모두 붙인다.
 */
export type TooltipPiece =
  | { kind: 'text'; text: string }
  | { kind: 'emphasis'; text: string }
  | { kind: 'value'; text: string; next?: string; unit?: string }

export type TooltipLine = TooltipPiece[]

/** 원문 글자 그대로의 `\n`, `\r`을 줄바꿈으로 */
export function unescapeLines(text: string): string {
  return text.replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n')
}

/** `#c…#` 강조만 나눈다(값 없음). 설명(desc)과 h가 없는 원문에 쓴다. */
export function emphasisPieces(text: string): TooltipPiece[] {
  const pieces: TooltipPiece[] = []
  const pattern = /#c([\s\S]*?)#/g
  let at = 0
  for (const m of text.matchAll(pattern)) {
    if (m.index > at) pieces.push({ kind: 'text', text: text.slice(at, m.index) })
    pieces.push({ kind: 'emphasis', text: m[1] })
    at = m.index + m[0].length
  }
  if (at < text.length) pieces.push({ kind: 'text', text: text.slice(at) })
  return pieces
}

/**
 * h 템플릿을 레벨 값으로 채운다. compare가 있으면 값이 다른 변수에 next를 붙인다.
 * 변수 이름은 levelText와 같이 가장 긴 이름부터 맞춘다(`#cooltime초`).
 */
export function templatePieces(
  template: string,
  common: ReadonlyMap<string, string>,
  level: number,
  compare: number | null
): TooltipPiece[] {
  const vars = new Set(common.keys())
  const source = emphasisLikeRaw(template)
  const pieces: TooltipPiece[] = []
  let emphasis = false
  const push = (text: string): void => {
    if (!text) return
    const kind = emphasis ? 'emphasis' : 'text'
    const last = pieces.at(-1)
    if (last && last.kind === kind) last.text += text
    else pieces.push({ kind, text })
  }
  // 순서: 다른 스킬 참조(`#[400011003]x`, 값을 알 수 없어 글로 둔다) · 강조 여는 `#c` · 변수 · 닫는 `#`
  const pattern =
    /#(\[\d+\][A-Za-z0-9_]*)|#c(?![A-Za-z0-9_])|#c(?=[0-9A-Z])|#([A-Za-z][A-Za-z0-9_]*)|#/g
  let at = 0
  for (const m of source.matchAll(pattern)) {
    push(source.slice(at, m.index))
    at = m.index + m[0].length
    if (m[1] !== undefined) {
      push(m[1])
      continue
    }
    const name = m[2]
    if (name === undefined) {
      // 강조 여닫기. `#c`는 열고, 홀로 선 `#`은 닫는다.
      emphasis = m[0] !== '#'
      continue
    }
    let matched = false
    for (let n = name.length; n > 0; n -= 1) {
      const key = name.slice(0, n)
      if (!vars.has(key) && key !== 'x') continue
      const now = skillVariableValue(key, common, level)
      if (now === undefined) break
      const text = formatSkillNumber(now)
      const other = compare === null ? undefined : skillVariableValue(key, common, compare)
      const next = other !== undefined && other !== now ? formatSkillNumber(other) : undefined
      pieces.push(next === undefined ? { kind: 'value', text } : { kind: 'value', text, next })
      push(name.slice(n))
      matched = true
      break
    }
    if (!matched) push(m[0])
  }
  push(source.slice(at))
  return attachUnits(pieces)
}

const UNIT = /^(%p|%|초|회|번|명|개|ms)/

/** 비교 값 바로 뒤의 단위를 값 조각으로 옮긴다. */
function attachUnits(pieces: TooltipPiece[]): TooltipPiece[] {
  pieces.forEach((piece, index) => {
    const after = pieces[index + 1]
    if (piece.kind !== 'value' || piece.next === undefined || !after || after.kind === 'value')
      return
    const unit = UNIT.exec(after.text)?.[0]
    if (!unit) return
    piece.unit = unit
    after.text = after.text.slice(unit.length)
  })
  return pieces.filter((piece) => piece.kind === 'value' || piece.text)
}

/** 조각을 줄바꿈 기준으로 줄로 나눈다. */
export function splitLines(pieces: readonly TooltipPiece[]): TooltipLine[] {
  const lines: TooltipLine[] = [[]]
  for (const piece of pieces) {
    const parts = unescapeLines(piece.text).split('\n')
    parts.forEach((part, index) => {
      if (index > 0) lines.push([])
      if (!part) return
      lines[lines.length - 1].push({ ...piece, text: part })
    })
  }
  return lines
}

/**
 * h가 없는 스킬: 레벨별 원문을 쓴다. 비교 레벨이면 비교 레벨 원문에서 바뀐 숫자를 강조한다.
 */
function rawPieces(detail: SkillDetail, level: number, compare: number | null): TooltipPiece[] {
  const desc = (lv: number): string => detail.levels.find((row) => row.level === lv)?.desc ?? ''
  if (compare === null) return emphasisPieces(desc(level))
  const now = desc(level)
  const next = desc(compare)
  return highlightChangedTokens(next, now).map((token) =>
    token.changed ? { kind: 'value', text: token.text } : { kind: 'text', text: token.text }
  )
}

export type SkillTooltipModel = {
  name: string
  maxLevel: number
  desc: TooltipLine[]
  level: number
  compare: number | null
  effect: TooltipLine[]
  reqSkillId: string | null
  reqSkillLevel: number
}

export function clampLevel(level: number, maxLevel: number): number {
  return Math.min(Math.max(1, Math.round(level)), Math.max(1, maxLevel))
}

export function skillTooltipModel(
  detail: SkillDetail,
  level: number,
  compare: number | null = null
): SkillTooltipModel {
  const maxLevel = detail.maxLevel || Number(detail.skill.maxLevel) || 1
  const lv = clampLevel(level, maxLevel)
  const cmp = compare === null ? null : clampLevel(compare, maxLevel)
  const template = typeof detail.h?.h === 'string' ? detail.h.h : ''
  const common = new Map(detail.common.map((row) => [row.name, String(row.value).trim()]))
  const effect = template ? templatePieces(template, common, lv, cmp) : rawPieces(detail, lv, cmp)
  const descText = (detail.h?.desc || detail.skill.skillDesc || '').trim()
  const req = detail.skill.reqSkill?.trim()
  return {
    name: (detail.skill.skillName ?? '').trim(),
    maxLevel,
    desc: splitLines(emphasisPieces(unescapeLines(descText))),
    level: lv,
    compare: cmp,
    effect: splitLines(effect),
    reqSkillId: req && req !== '0' ? req : null,
    reqSkillLevel: Number(detail.skill.reqSkillLevel) || 0
  }
}
