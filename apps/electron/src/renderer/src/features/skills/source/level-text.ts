import { formatSkillNumber, skillVariableValue } from '../../../../../shared/skill-formula'
import type { SkillDetail } from '../../../../../shared/skill-groups'

/**
 * 한 레벨의 설명. h 설명(template)의 #변수를 그 레벨 값으로 바꾼 글(plain)과 ms_skillLevel 원문(raw).
 * h가 없으면 plain은 원문이다.
 */
export function levelText(detail: SkillDetail, level: number) {
  const template = typeof detail.h?.h === 'string' ? detail.h.h : ''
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
