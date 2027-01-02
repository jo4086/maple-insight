/**
 * 넥슨 Open API 문서 변경 감시(사용자 요청 2027-01-01). 문서 페이지(docsUrl)의 __NEXT_DATA__에 카테고리별 OpenAPI YAML 파일이
 * 있고, 파일 이름에 수정 시각이 들어 있다(예: 14_ko_script20261217040633.yaml). 이름이 바뀐 파일만 받아 이전 파일과 비교한다.
 */
export type ApiDocCategory = { id: number; name: string; fileName: string; fileUrl: string }
export type ApiDocChange = {
  category: string
  kind: '추가' | '변경' | '삭제'
  fileName: string
  /** 사람이 읽는 변경 줄(경로 · 매개변수 · enum · 응답 필드) */
  lines: string[]
}
export type ApiDocCheckResult =
  | { status: 'ok'; baseline: boolean; checkedAt: string; changes: ApiDocChange[] }
  | { status: 'error'; message: string }

/** 지금까지 감지한 문서 변경 기록(최근 것부터)과 마지막 확인 시각 */
export type ApiDocLog = {
  checkedAt: string | null
  changes: (ApiDocChange & { detectedAt: string })[]
}

export const validDocFile = (name: unknown): name is string =>
  typeof name === 'string' && /^\d+_ko_script\d{14}\.yaml$/.test(name)
export const docFileBase = 'https://openapi.nexon.com/static/api/maplestory/'

/** 문서 페이지 HTML → 한국어 카테고리 목록 */
export function parseCategories(html: string): ApiDocCategory[] {
  const match = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(
    html
  )
  if (!match) throw new Error('문서 페이지 형식이 바뀌었습니다.')
  const data = JSON.parse(match[1]) as {
    props?: {
      pageProps?: {
        categoryResult?: {
          id: number
          categoryName: string
          language?: { code: string; fileName: string; fileUrl: string }[]
        }[]
      }
    }
  }
  const categories = data.props?.pageProps?.categoryResult
  if (!Array.isArray(categories)) throw new Error('문서 카테고리를 찾지 못했습니다.')
  return categories.flatMap((c) => {
    const ko = c.language?.find((l) => l.code === 'ko')
    if (!ko || !validDocFile(ko.fileName) || ko.fileUrl !== docFileBase + ko.fileName) return []
    return [{ id: c.id, name: c.categoryName, fileName: ko.fileName, fileUrl: ko.fileUrl }]
  })
}

type Schema = {
  type?: string
  properties?: Record<string, Schema>
  items?: Schema
  enum?: unknown[]
  $ref?: string
}
type Parameter = { name: string; in?: string; required?: boolean; schema?: Schema }
type Operation = {
  parameters?: Parameter[]
  responses?: Record<string, { content?: Record<string, { schema?: Schema }> }>
}
export type OpenApiDoc = {
  paths?: Record<string, Record<string, Operation>>
  components?: { schemas?: Record<string, Schema> }
}

const METHODS = ['get', 'post', 'put', 'delete', 'patch']

function resolveRef(doc: OpenApiDoc, schema: Schema | undefined): Schema | undefined {
  const name = schema?.$ref?.split('/').pop()
  return name ? doc.components?.schemas?.[name] : schema
}

/** 응답 스키마의 필드 경로(a.b[].c) */
function fields(doc: OpenApiDoc, schema: Schema | undefined, prefix = '', depth = 0): string[] {
  const s = resolveRef(doc, schema)
  if (!s || depth > 8) return []
  if (s.items) return fields(doc, s.items, prefix + '[]', depth + 1)
  return Object.entries(s.properties ?? {}).flatMap(([key, child]) => {
    const path = prefix ? prefix + '.' + key : key
    return [path, ...fields(doc, child, path, depth + 1)]
  })
}

function operations(doc: OpenApiDoc) {
  const out = new Map<string, Operation>()
  for (const [path, item] of Object.entries(doc.paths ?? {}))
    for (const method of METHODS)
      if (item?.[method]) out.set(method.toUpperCase() + ' ' + path, item[method])
  return out
}

const diffList = <T>(before: T[], after: T[]) => ({
  added: after.filter((v) => !before.includes(v)),
  removed: before.filter((v) => !after.includes(v))
})

/** 두 OpenAPI 문서의 차이: 경로 추가 · 삭제, 매개변수 추가 · 삭제 · enum, 응답 필드 추가 · 삭제 */
export function diffDocs(before: OpenApiDoc, after: OpenApiDoc): string[] {
  const lines: string[] = []
  const a = operations(before)
  const b = operations(after)
  const paths = diffList([...a.keys()], [...b.keys()])
  paths.added.forEach((p) => lines.push('+ API ' + p))
  paths.removed.forEach((p) => lines.push('- API ' + p))
  for (const [key, next] of b) {
    const prev = a.get(key)
    if (!prev) continue
    const params = (op: Operation) => (op.parameters ?? []).filter((p) => p.in !== 'header')
    const prevParams = new Map(params(prev).map((p) => [p.name, p]))
    const nextParams = new Map(params(next).map((p) => [p.name, p]))
    const names = diffList([...prevParams.keys()], [...nextParams.keys()])
    names.added.forEach((n) => lines.push(`+ ${key} 매개변수 ${n}`))
    names.removed.forEach((n) => lines.push(`- ${key} 매개변수 ${n}`))
    for (const [name, param] of nextParams) {
      const old = prevParams.get(name)
      if (!old) continue
      const values = diffList(
        (old.schema?.enum ?? []).map(String),
        (param.schema?.enum ?? []).map(String)
      )
      values.added.forEach((v) => lines.push(`+ ${key} ${name} 값 ${v.trim()}`))
      values.removed.forEach((v) => lines.push(`- ${key} ${name} 값 ${v.trim()}`))
      if (!!old.required !== !!param.required)
        lines.push(`~ ${key} ${name} ${param.required ? '필수로 바뀜' : '선택으로 바뀜'}`)
    }
    const response = (doc: OpenApiDoc, op: Operation) =>
      fields(doc, op.responses?.['200']?.content?.['application/json']?.schema)
    const props = diffList(response(before, prev), response(after, next))
    props.added.forEach((f) => lines.push(`+ ${key} 응답 ${f}`))
    props.removed.forEach((f) => lines.push(`- ${key} 응답 ${f}`))
  }
  return lines
}
