export const skillSourceSections = ['스킬 정보', '스킬 설명', '스킬 공식', '스킬 레벨'] as const
export type SkillSourceSection = (typeof skillSourceSections)[number]

export type MarkupToken =
  { kind: 'text'; text: string; color?: boolean } | { kind: 'var'; name: string; color?: boolean }

const VAR = /^[A-Za-z][A-Za-z0-9_]*/

/**
 * 스킬 설명의 게임 표시 문법을 나눈다.
 * - `\r\n`·`\n`·`\r`(원본의 리터럴 백슬래시 표기)은 줄바꿈
 * - `#이름`이 그 스킬 공식(`ms_skillCommon`)의 항목이거나 `x`이면 변수
 * - 그 밖의 `#c`는 다음 `#`까지 색 강조 (`#c반전 카드#`). 닫는 `#`이 없으면 끝까지
 */
export function parseSkillMarkup(raw: string, vars: ReadonlySet<string>): MarkupToken[] {
  const text = raw.replace(/\\r\\n|\\n|\\r/g, '\n')
  const out: MarkupToken[] = []
  let color = false
  let buf = ''
  const flush = () => {
    if (buf) out.push({ kind: 'text', text: buf, ...(color && { color }) })
    buf = ''
  }
  for (let i = 0; i < text.length;) {
    if (text[i] !== '#') {
      buf += text[i++]
      continue
    }
    const name = VAR.exec(text.slice(i + 1))?.[0] ?? ''
    // 가장 긴 변수 이름부터 맞춘다(`#cooltime초`, `#damage%`).
    let match = ''
    for (let n = name.length; n > 0; n -= 1)
      if (vars.has(name.slice(0, n)) || name.slice(0, n) === 'x') {
        match = name.slice(0, n)
        break
      }
    flush()
    if (match) {
      out.push({ kind: 'var', name: match, ...(color && { color }) })
      i += 1 + match.length
    } else if (!color && text[i + 1] === 'c') {
      color = true
      i += 2
    } else {
      // 색 구간을 닫는 `#`, 또는 해석하지 못한 `#`
      if (color) color = false
      else buf += '#'
      i += 1
    }
  }
  flush()
  return out
}
