/**
 * ms_skillCommon 공식 계산.
 *
 * TODO(이식): 시뮬레이션에서도 같은 공식을 쓰므로 `@maple/calculator`(packages/calculator/src/skill/formula.ts)로
 * 옮길 예정이다. 그때까지 Electron 안에서만 쓰며, 옮기기 쉽도록 React·Electron·파일 접근에 의존하지 않는다.
 *
 * 규칙 (1.2.421 전체 공식을 레벨별로 계산해 ms_skillLevel 원문과 대조, 숫자 불일치 0건으로 확인):
 * - `x` = 현재 스킬 레벨. 단, 그 스킬 공식에 `x`라는 항목이 있으면 설명의 `#x`는 그 항목 값이다.
 * - `u(v)` = 올림, `d(v)` = 내림
 * - `logN(v)` = 밑이 N인 로그의 내림 (예: `log7(x)`, `log20(x)`)
 * - 연산은 `+ - * /`와 괄호. 그 밖의 글자가 있으면 계산하지 않는다(undefined).
 */

type Token =
  { kind: 'num'; value: number } | { kind: 'id'; name: string } | { kind: 'op'; op: string }

function tokenize(source: string): Token[] | undefined {
  const tokens: Token[] = []
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z]+\d*)|([-+*/()]))/y
  let match: RegExpExecArray | null
  let index = 0
  while (index < source.length) {
    re.lastIndex = index
    match = re.exec(source)
    if (!match) return source.slice(index).trim() ? undefined : tokens
    index = re.lastIndex
    if (match[1]) tokens.push({ kind: 'num', value: Number(match[1]) })
    else if (match[2]) tokens.push({ kind: 'id', name: match[2] })
    else tokens.push({ kind: 'op', op: match[3] })
  }
  return tokens
}

const functions: Record<string, (v: number) => number> = { u: Math.ceil, d: Math.floor }

function callFunction(name: string, value: number): number | undefined {
  if (functions[name]) return functions[name](value)
  const base = /^log(\d+)$/.exec(name)?.[1]
  if (base) return value > 0 ? Math.floor(Math.log(value) / Math.log(Number(base)) + 1e-9) : 0
  return undefined
}

/** 공식을 레벨 `x`로 계산한다. 해석할 수 없으면 undefined. */
export function evaluateSkillFormula(formula: string, level: number): number | undefined {
  const parsed = tokenize(formula)
  if (!parsed?.length) return undefined
  const tokens: Token[] = parsed
  let i = 0
  const peek = () => tokens[i]
  const isOp = (op: string) => peek()?.kind === 'op' && (peek() as { op: string }).op === op

  function primary(): number | undefined {
    const token = tokens[i++]
    if (!token) return undefined
    if (token.kind === 'num') return token.value
    if (token.kind === 'op') {
      if (token.op === '-') {
        const v = primary()
        return v === undefined ? undefined : -v
      }
      if (token.op !== '(') return undefined
      const v = sum()
      if (!isOp(')')) return undefined
      i++
      return v
    }
    if (token.name === 'x') return level
    if (!isOp('(')) return undefined
    i++
    const arg = sum()
    if (arg === undefined || !isOp(')')) return undefined
    i++
    return callFunction(token.name, arg)
  }
  function product(): number | undefined {
    let left = primary()
    while (left !== undefined && (isOp('*') || isOp('/'))) {
      const op = (tokens[i++] as { op: string }).op
      const right = primary()
      if (right === undefined) return undefined
      left = op === '*' ? left * right : left / right
    }
    return left
  }
  function sum(): number | undefined {
    let left = product()
    while (left !== undefined && (isOp('+') || isOp('-'))) {
      const op = (tokens[i++] as { op: string }).op
      const right = product()
      if (right === undefined) return undefined
      left = op === '+' ? left + right : left - right
    }
    return left
  }
  const value = sum()
  return i === tokens.length && value !== undefined && Number.isFinite(value) ? value : undefined
}

/** 설명 변수 값. 공식 항목이 있으면 그 계산값, 없고 이름이 `x`이면 레벨. */
export function skillVariableValue(
  name: string,
  common: ReadonlyMap<string, string>,
  level: number
): number | undefined {
  const formula = common.get(name)
  if (formula !== undefined) return evaluateSkillFormula(formula, level)
  return name === 'x' ? level : undefined
}

/** 레벨에 따라 바뀌는 값인지. 공식에 `x`가 있거나, 공식 없이 `#x`(레벨 자체)이면 true. */
export function isLevelDependent(name: string, common: ReadonlyMap<string, string>): boolean {
  const formula = common.get(name)
  if (formula === undefined) return name === 'x'
  return /(^|[^A-Za-z])x([^A-Za-z]|$)/.test(formula)
}

/** 게임 설명처럼 정수는 그대로, 소수는 필요한 자리까지 보인다. */
export function formatSkillNumber(value: number): string {
  return String(Math.round(value * 1e6) / 1e6)
}
