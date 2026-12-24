import { formatSkillNumber, skillVariableValue } from '../../../../../shared/skill-formula'
import type { SkillDetail } from '../../../../../shared/skill-groups'

/**
 * 한 레벨의 설명. h 설명(template)의 #변수를 그 레벨 값으로 바꾼 글(plain)과 ms_skillLevel 원문(raw).
 * h가 없으면 plain은 원문이다.
 */
export function levelText(detail: SkillDetail, level: number) {
  // h는 강조를 `#일반 상태#`로, 원문은 `#c일반 상태#`로 쓴다. 영문자로 시작하지 않는 #…#(변수가 아님)를 원문 강조 표기로 맞춘다.
  const template = typeof detail.h?.h === 'string' ? emphasisLikeRaw(detail.h.h) : ''
  const common = new Map(detail.common.map((row) => [row.name, String(row.value).trim()]))
  const vars = new Set(common.keys())
  const raw = detail.levels.find((row) => row.level === level)?.desc ?? ''
  const plain = template
    ? template.replace(/#([A-Za-z][A-Za-z0-9_]*)/g, (mark, name: string) => {
        // 가장 긴 변수 이름부터 맞춘다(`#cooltime초`).
        for (let n = name.length; n > 0; n -= 1) {
          const key = name.slice(0, n)
          if (!vars.has(key) && key !== 'x') continue
          const v = skillVariableValue(key, common, level)
          return v === undefined ? mark : formatSkillNumber(v) + name.slice(n)
        }
        return mark
      })
    : raw
  // 끝의 공백 · 탭은 h에만 있거나(시프 커닝) 원문에만 있어서(크리스탈 스로우) 비교에서 뺀다.
  const differs = plain.trimEnd() !== raw.trimEnd()
  return { template, common, vars, raw, plain, differs }
}

/**
 * h는 강조를 `#일반 상태#`로, 원문(levelDesc)은 `#c일반 상태#`로 쓴다. h의 강조 여는 #만 `#c`로 바꾼다.
 * 앞에서부터 읽으며 강조 안인지 기억한다: 강조 안의 홀로 선 #은 닫는 #이고(`#c[소용돌이]#: …`의 「:」 앞),
 * 변수(#cr, #cooltime)와 다른 스킬 참조(#[400011003]x)는 그대로 둔다.
 */
export function emphasisLikeRaw(h: string): string {
  let open = false
  return h.replace(/#c(?![A-Za-z0-9_])|#[A-Za-z][A-Za-z0-9_]*|#/g, (mark, at: number) => {
    // 여는 `#c`: 뒤가 단어 문자가 아니거나(`#c[소용돌이]`), 숫자 · 대문자로 시작하는 원문식 강조(`#c15마리#`, `#cNPC…#`).
    // 변수는 소문자로 시작한다(#cooltime, #cr).
    if (
      mark.startsWith('#c') &&
      (mark === '#c' ? !/[A-Za-z0-9_]/.test(h[at + 2] ?? '') : /[0-9A-Z]/.test(mark[2]))
    ) {
      open = true
      return mark
    }
    if (mark !== '#') return mark
    if (open) {
      open = false
      return mark
    }
    const next = h.slice(at + 1, at + 3)
    // 맨 끝의 짝 없는 #은 원문에서 빠진다(서클 오브 마나Ⅱ 「…공격#」).
    if (!next) return ''
    // 짝 없는 #은 원문에서 #c가 된다(「공격#\n」 → 「공격#c\n」, 「#4중첩#」). 공백 · # · 영문자 앞과 스킬 참조 #[숫자]는 그대로.
    if (/^[\s#A-Za-z]/.test(next) || /^\[\d/.test(next)) return mark
    open = true
    return '#c'
  })
}
