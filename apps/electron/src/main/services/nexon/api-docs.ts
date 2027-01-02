import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { parse } from 'yaml'

import {
  diffDocs,
  parseCategories,
  validDocFile,
  type ApiDocCategory,
  type ApiDocChange,
  type ApiDocCheckResult,
  type ApiDocLog,
  type OpenApiDoc
} from '../../../shared/api-docs'
import { docsUrl } from '../../../shared/character-search'

type Index = { checkedAt: string; categories: ApiDocCategory[] }

async function writeAtomic(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path + '.tmp', text)
  await rename(path + '.tmp', path)
}

async function getText(request: typeof fetch, url: string): Promise<string> {
  const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

/**
 * 데이터 루트/nexon/api-docs에 문서 목록(index.json) · YAML(files/) · 변경 기록(changes.json)을 둔다.
 * 처음 실행은 기준만 저장하고(baseline) 변경으로 알리지 않는다.
 */
export function createApiDocsWatch(dataRoot: () => string, request: typeof fetch = fetch) {
  const dir = () => join(dataRoot(), 'nexon', 'api-docs')
  let running: Promise<ApiDocCheckResult> | null = null
  async function readJson<T>(path: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(path, 'utf8')) as T
    } catch {
      return null
    }
  }
  async function check(): Promise<ApiDocCheckResult> {
    try {
      const categories = parseCategories(await getText(request, docsUrl))
      if (!categories.length) return { status: 'error', message: '문서 카테고리가 비어 있습니다.' }
      const previous = await readJson<Index>(join(dir(), 'index.json'))
      const before = new Map(previous?.categories.map((c) => [c.id, c]) ?? [])
      const changes: ApiDocChange[] = []
      for (const category of categories) {
        const old = before.get(category.id)
        const file = join(dir(), 'files', category.fileName)
        if (old?.fileName === category.fileName) continue
        const text = await getText(request, category.fileUrl)
        const next = parse(text) as OpenApiDoc
        await writeAtomic(file, text)
        if (!previous) continue
        let lines: string[] = []
        if (old && validDocFile(old.fileName)) {
          const prevText = await readFile(join(dir(), 'files', old.fileName), 'utf8').catch(
            () => ''
          )
          lines = prevText ? diffDocs(parse(prevText) as OpenApiDoc, next) : ['이전 파일 없음']
          if (!lines.length) lines = ['설명 · 예시만 바뀜']
        }
        changes.push({
          category: category.name,
          kind: old ? '변경' : '추가',
          fileName: category.fileName,
          lines
        })
      }
      const ids = new Set(categories.map((c) => c.id))
      for (const old of previous?.categories ?? [])
        if (!ids.has(old.id))
          changes.push({ category: old.name, kind: '삭제', fileName: old.fileName, lines: [] })
      const checkedAt = new Date().toISOString()
      await writeAtomic(
        join(dir(), 'index.json'),
        JSON.stringify({ checkedAt, categories }, null, 1)
      )
      if (changes.length) {
        const log = (await readJson<unknown[]>(join(dir(), 'changes.json'))) ?? []
        await writeAtomic(
          join(dir(), 'changes.json'),
          JSON.stringify(
            [...changes.map((c) => ({ detectedAt: checkedAt, ...c })), ...log],
            null,
            1
          )
        )
      }
      return { status: 'ok', baseline: !previous, checkedAt, changes }
    } catch (error) {
      return {
        status: 'error',
        message:
          'API 문서를 확인하지 못했습니다: ' + (error instanceof Error ? error.message : '오류')
      }
    }
  }
  // 동시에 여러 번 불러도 한 번만 확인한다.
  return () => (running ??= check().finally(() => (running = null)))
}

/** 변경 기록(changes.json)과 마지막 확인 시각(index.json). 없으면 빈 기록 */
export async function readApiDocsLog(dataRoot: string, limit = 100): Promise<ApiDocLog> {
  const dir = join(dataRoot, 'nexon', 'api-docs')
  const read = async <T>(name: string): Promise<T | null> =>
    JSON.parse(await readFile(join(dir, name), 'utf8').catch(() => 'null')) as T | null
  const index = await read<Index>('index.json')
  const changes = (await read<ApiDocLog['changes']>('changes.json')) ?? []
  return { checkedAt: index?.checkedAt ?? null, changes: changes.slice(0, limit) }
}
