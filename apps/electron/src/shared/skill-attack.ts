import { attackOverrides, type AttackOverride } from './skill-attack-overrides'
import type { SkillSummary } from './skill-data'
import { skillVariableValue } from './skill-formula'

export type ActionData = {
  actions: { name: string; delay: number }[]
  keyDown: boolean
  timing?: Record<string, number>
}
export type AttackSource = {
  h: string
  formulas: Record<string, string>
  action?: ActionData
}
export type AttackSkill = SkillSummary &
  AttackSource & { stage: number; fifthCore?: { id: string; name: string }; section?: string }

function resolve(token: string, common: Map<string, string>, level: number) {
  const key = token.slice(1)
  const variable = token.startsWith('#')
  return {
    token,
    formula: variable ? (common.get(key) ?? (key === 'x' ? 'x' : '—')) : token,
    value: variable ? skillVariableValue(key, common, level) : Number(token)
  }
}

function lines(h: string) {
  return h
    .replace(/\\r|\r/g, '')
    .replace(/\\n/g, '\n')
    .split('\n')
}

export function extractPhases(h: string, common: Map<string, string>, level: number) {
  return lines(h).flatMap((line) => {
    const matches = [
      ...line.matchAll(
        /(#\w+|\d+)%\s*의?\s*데미지로\s*(?:최대\s*(?:#\w+|\d+)명의\s*적(?:을|에게)\s*)?(#\w+|\d+)번/g
      )
    ]
    return matches.map((match, i) => {
      const tail = line
        .slice(match.index + match[0].length, matches[i + 1]?.index)
        .split(/[.!?]/)[0]
      const repeat = /(#\w+|\d+)\s*(?:회|번)\s*(?:발동|발생|반복)/.exec(tail)
      return {
        text: match[0] + (repeat ? tail.slice(0, repeat.index + repeat[0].length) : ''),
        damage: resolve(match[1], common, level),
        hits: resolve(match[2], common, level),
        casts: resolve(repeat?.[1] ?? '1', common, level)
      }
    })
  })
}

// packages/calculator/src/temporary/skill-delay.ts와 동일한 30ms 올림
export function attackDelay(delay: number, speed = 8) {
  return Math.ceil((delay * (20 - speed)) / 16 / 30) * 30
}

export function delays(
  skill: Pick<ReturnType<typeof prepare>, 'action' | 'formulas' | 'value'>,
  override?: AttackOverride,
  buff = false
) {
  const fromCommon = skill.formulas.attackDelay !== undefined
  const initial = fromCommon ? skill.value('#attackDelay') : skill.action?.actions[0]?.delay
  // 캔슬 차감은 추론이다(액션 660 − 210 = 쿼드러플 스로우 450). 액션 길이에만 적용하고,
  // attackDelay는 이미 실제 딜레이로 보고 빼지 않는다(빼면 1.2.422에서 7개가 음수가 된다).
  const hasCancel = !fromCommon && skill.formulas.cancelableTime !== undefined
  const cancel = hasCancel ? skill.value('#cancelableTime') : 0
  // 음수는 상세에서만 보여 주고 공속 계산에서 제외한다.
  const deducted = initial === undefined || cancel === undefined ? undefined : initial - cancel
  const base = deducted !== undefined && deducted >= 0 ? deducted : undefined
  const fixed = !!override?.fixedSpeed || buff
  return {
    source: fromCommon ? 'attackDelay' : '액션',
    initial,
    hasCancel,
    cancel,
    deducted,
    needsReview: base === undefined && (fromCommon || hasCancel),
    base,
    fixed,
    full:
      base === undefined
        ? undefined
        : (override?.delayOverride ?? (fixed ? base : attackDelay(base)))
  }
}

const patterns = new Map([
  ['리인포스', /^데미지 (#\w+|\d+)% 증가$/],
  ['보너스 어택', /^공격 횟수 (#\w+|\d+) 증가$/],
  ['보스 킬러', /^보스 몬스터 공격 시 데미지 (#\w+|\d+)% 증가$/],
  ['이그노어 가드', /^(?:몬스터 )?방어율 무시 (#\w+|\d+)% (?:추가 )?증가$/],
  ['크리티컬 레이트', /^크리티컬 확률 (#\w+|\d+)% 증가$/],
  ['쿨타임 리듀스', /^재사용 대기시간 (#\w+|\d+)% 감소$/],
  ['스플릿 어택', /^공격 횟수 (#\w+|\d+) 증가, 데미지 원래의 (#\w+|\d+)%로 감소$/]
])
const defaults = new Set(['리인포스', '보너스 어택', '보스 킬러', '이그노어 가드'])

/** 6차 강화판 이름(「레이징 블로우 VI」)의 원래 스킬 이름 */
export function baseName(name: string): string {
  return name.replace(/\s+(?:VI|Ⅵ)$/, '')
}

function prepare(skill: AttackSkill, levels: Record<string, number>) {
  const boost = skill.jobId === '40000' && !!skill.formulas.damR_5th
  const max = boost ? 60 : (skill.maxLevel ?? 1)
  const levelId = skill.fifthCore?.id ?? skill.skillId
  const level =
    skill.stage === 6 || boost ? Math.max(0, Math.min(max, levels[levelId] ?? max)) : max
  const common = new Map(Object.entries(skill.formulas))
  const value = (token: string) => resolve(token, common, level).value
  const phases = extractPhases(skill.h, common, level)
  return { ...skill, boost, levelId, maxLevel: max, level, value, phases }
}

// 호출자가 선택 직업의 스킬과 그 직업에 속하는 코어만 넘긴다.
export function attackSheet(
  skills: AttackSkill[],
  levels: Record<string, number> = {},
  enabled: Record<string, boolean> = {}
) {
  const all = skills.map((s) => prepare(s, levels))
  const attacks = all.filter((s) => s.hyper !== 1 && s.phases.length)
  const targets = new Set(attacks.flatMap((s) => [s.skillName, baseName(s.skillName)]))
  const hypers = all.flatMap((s) => {
    if (s.hyper !== 1) return []
    const at = s.skillName.lastIndexOf('-')
    const list = /^([^.\n]+,[^.\n]+?)의\s+[^.]*증가시킨다/.exec(s.skillDesc?.trim() ?? '')
    const names = list ? list[1].split(',').map((n) => n.trim()) : [s.skillName.slice(0, at).trim()]
    if (at < 1) return []
    const kind = s.skillName.slice(at + 1).trim()
    const match = patterns.get(kind)?.exec(s.h.trim().replace(/\.$/, ''))
    const amount = match ? s.value(match[1]) : undefined
    const scale = match?.[2] ? s.value(match[2]) : 100
    const checked = enabled[s.skillId] ?? defaults.has(kind)
    return [
      {
        ...s,
        names,
        kind,
        amount,
        scale,
        checked,
        valid:
          names.some((name) => targets.has(name)) && amount !== undefined && scale !== undefined
      }
    ]
  })
  const attackNames = new Set(attacks.map((s) => s.skillName))
  const dependencies = all.flatMap((s) => {
    if (!s.level || s.hyper === 1) return []
    return lines(s.h).flatMap((line) =>
      [...line.matchAll(/([^,\n[\].]+?)의?\s+데미지\s+(#\w+|\d+)%p(?=\s*(?:,|증가))/g)].flatMap(
        (m) => {
          const amount = s.value(m[2])
          if (amount === undefined) return []
          return m[1]
            .replace(/^패시브 효과\s*:\s*/, '')
            .trim()
            .split(/[와과]\s+/)
            .map((name) => {
              const vi = name + ' VI'
              const target = s.stage === 6 && attackNames.has(vi) ? vi : name
              return { target, amount, source: s.skillName, id: s.skillId, stage: s.stage }
            })
        }
      )
    )
  })
  const unlinked = dependencies.filter((d) => !attackNames.has(d.target))
  const boosts = all
    .filter((s) => s.boost)
    .map((s) => {
      const names =
        /^(.+?)의 최종 데미지/
          .exec(s.h)?.[1]
          .split('/')
          .map((n) => n.trim()) ?? []
      const stat = (key: string) => (s.level ? (s.value(key) ?? 0) : 0)
      return {
        ...s,
        names,
        final: stat('#damR_5th'),
        ignore: stat('#ignoreMobpdpR'),
        boss: stat('#bdR')
      }
    })
  const fifthEnhancements = boosts.filter(
    (s, i) => boosts.findIndex((b) => b.levelId === s.levelId) === i
  )
  const enhancements = all.filter(
    (s) => s.stage === 6 && !s.phases.length && (s.jobId === '50000' || s.h.includes('%p 증가'))
  )
  const rows = attacks.map((s) => {
    const override = attackOverrides[s.skillId]
    const deps = dependencies.filter(
      (d) =>
        d.target === s.skillName &&
        d.id !== s.skillId &&
        (d.stage === 6 || baseName(s.skillName) === s.skillName)
    )
    const cores = boosts.filter((c) => c.names.includes(baseName(s.skillName)))
    const fifthFactor = cores.reduce((factor, c) => factor * (1 + c.final / 100), 1)
    const bonus = deps.reduce((sum, d) => sum + d.amount, 0)
    // 6차 강화판(「… VI」)은 원래 스킬의 하이퍼 패시브를 이어받는다.
    const applied = hypers.filter(
      (h) =>
        (h.names.includes(s.skillName) || h.names.includes(baseName(s.skillName))) &&
        h.checked &&
        h.valid
    )
    const sum = (kind: string) =>
      applied.reduce((n, h) => n + (h.kind === kind ? (h.amount ?? 0) : 0), 0)
    const hits = sum('보너스 어택') + sum('스플릿 어택')
    const factor = applied.reduce((n, h) => (n * (h.scale ?? 100)) / 100, 1)
    const hyperIgnore = applied
      .filter((h) => h.kind === '이그노어 가드')
      .reduce((n, h) => n + ((100 - n) * (h.amount ?? 0)) / 100, s.value('#ignoreMobpdpR') ?? 0)
    const ignore = cores.reduce((n, c) => n + ((100 - n) * c.ignore) / 100, hyperIgnore)
    const branch = override?.branch
    const pick = (indices: number[]) => indices.flatMap((i) => s.phases[i] ?? [])
    const active = branch ? pick(branch.use) : s.phases
    const phases = active.map((p) => ({
      ...p,
      finalDamage: !s.level
        ? 0
        : p.damage.value === undefined
          ? undefined
          : (p.damage.value + bonus) * factor,
      finalHits: !s.level ? 0 : p.hits.value === undefined ? undefined : p.hits.value + hits,
      finalCasts: s.level ? p.casts.value : 0
    }))
    const buff = !!s.formulas.time && Object.keys(s.formulas).some((k) => k.startsWith('indie'))
    const delay = delays(s, override, buff)
    const cooldown = s.value('#cooltime')
    const core = enhancements.find((c) => c.skillName === s.skillName + ' 강화')
    const coreBonus = core?.level === 0 ? 0 : core?.value('#damR_6th')
    return {
      ...s,
      coreBonus,
      phases,
      alternate: branch ? pick(branch.alternate) : [],
      override,
      // 분기 재정의가 있으면 사람이 이미 확인한 것이다.
      needsReview: (s.phases.length > 1 && !branch) || delay.needsReview,
      deps,
      applied,
      delay,
      damage: sum('리인포스'),
      cores,
      fifthFactor,
      boss: cores.reduce((n, c) => n + c.boss, sum('보스 킬러')),
      ignore,
      critical: sum('크리티컬 레이트'),
      cooldown: cooldown === undefined ? undefined : (cooldown * (100 - sum('쿨타임 리듀스'))) / 100
    }
  })
  return { rows, hypers, enhancements, fifthEnhancements, unlinked }
}
