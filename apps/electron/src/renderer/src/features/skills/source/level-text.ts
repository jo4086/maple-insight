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
  return { template, common, vars, raw, plain }
}

/**
 * h는 강조를 `#일반 상태#`로, 원문(levelDesc)은 `#c일반 상태#`로 쓴다. h의 강조 여는 #만 `#c`로 바꾼다.
 * 앞에서부터 읽으며 강조 안인지 기억한다: 강조 안의 홀로 선 #은 닫는 #이고(`#c[소용돌이]#: …`의 「:」 앞),
 * 변수(#cr, #cooltime)와 다른 스킬 참조(#[400011003]x)는 그대로 둔다.
 */
export function emphasisLikeRaw(h: string): string {
  let open = false
  return h.replace(/#c(?![A-Za-z0-9_])|#[A-Za-z][A-Za-z0-9_]*|#/g, (mark, at: number) => {
    if (mark === '#c' && !/[A-Za-z0-9_]/.test(h[at + 2] ?? '')) {
      open = true
      return mark
    }
    if (mark !== '#') return mark
    if (open) {
      open = false
      return mark
    }
    const next = h.slice(at + 1, at + 3)
    if (!next || /^[\s#A-Za-z0-9\\]/.test(next) || /^\[\d/.test(next)) return mark
    open = true
    return '#c'
  })
}
