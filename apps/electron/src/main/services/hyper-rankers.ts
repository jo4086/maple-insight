import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import {
  rankingClasses,
  summarize,
  type HyperCollectAllResult,
  type HyperCollectResult,
  type HyperRankerStore,
  type HyperSummary
} from '../../shared/hyper-rankers'

const root = 'https://open.api.nexon.com/maplestory/v1/'

/** 랭킹은 전날 기준으로 집계된다(KST). */
export function rankingDate(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000 - 24 * 3600_000).toISOString().slice(0, 10)
}

// 키는 main 프로세스에서만 읽고 결과 · 오류 문구에 넣지 않는다.
async function getJson(request: typeof fetch, url: URL, key: string): Promise<unknown> {
  const response = await request(url, {
    headers: { 'x-nxopen-api-key': key },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

/** 동시에 조회할 캐릭터 수(서비스 단계 키: 초당 500건) */
const CONCURRENCY = 5

export function createHyperRankerService(dataRoot: () => string, request: typeof fetch = fetch) {
  const file = () => join(dataRoot(), 'nexon', 'hyper-passives.json')
  let busy = false
  async function load(): Promise<HyperRankerStore> {
    try {
      const store = JSON.parse(await readFile(file(), 'utf8')) as HyperRankerStore
      return store && typeof store.classes === 'object' ? store : { classes: {} }
    } catch {
      return { classes: {} }
    }
  }
  async function save(store: HyperRankerStore): Promise<void> {
    await mkdir(dirname(file()), { recursive: true })
    const temp = file() + '.tmp'
    await writeFile(temp, JSON.stringify(store, null, 1))
    await rename(temp, file())
  }
  const validClass = (value: unknown): value is string =>
    typeof value === 'string' && (rankingClasses as readonly string[]).includes(value)

  async function summary(className: unknown): Promise<HyperSummary> {
    if (!validClass(className)) throw new Error('잘못된 직업입니다.')
    return summarize(await load(), className)
  }

  /** 한 캐릭터: ocid → 하이퍼 패시브. 실패(이름 변경 · 일시 오류)는 null */
  async function fetchRanker(key: string, name: string) {
    try {
      const id = new URL('id', root)
      id.searchParams.set('character_name', name)
      const ocid = ((await getJson(request, id, key)) as { ocid?: unknown }).ocid
      if (typeof ocid !== 'string') return null
      const skill = new URL('character/skill', root)
      skill.searchParams.set('ocid', ocid)
      skill.searchParams.set('character_skill_grade', 'hyperpassive')
      const data = (await getJson(request, skill, key)) as {
        character_skill?: { skill_name: string; skill_level: number }[]
      }
      const skills = (data.character_skill ?? [])
        .filter((s) => typeof s.skill_name === 'string' && Number(s.skill_level) > 0)
        .map((s) => s.skill_name)
      return { ocid, skills }
    } catch {
      return null
    }
  }

  /** 랭킹 상위에서 아직 조회하지 않은 캐릭터를 count명까지 조회해 store에 넣는다. 5명씩 동시에 조회하고 묶음마다 저장한다. */
  async function collectClass(
    store: HyperRankerStore,
    className: string,
    count: number,
    key: string,
    progress: (text: string) => void
  ): Promise<{ added: number; targets: number }> {
    const date = rankingDate()
    progress(`${className} 랭킹 조회 중(${date})`)
    const url = new URL('ranking/overall', root)
    url.searchParams.set('date', date)
    url.searchParams.set('class', className)
    const ranking = (
      (await getJson(request, url, key)) as {
        ranking?: { ranking: number; character_name: string }[]
      }
    ).ranking
    if (!Array.isArray(ranking)) throw new Error('랭킹 응답 형식이 다릅니다.')
    const known = store.classes[className] ?? {}
    const targets = ranking
      .filter((r) => typeof r.character_name === 'string' && !known[r.character_name])
      .slice(0, count)
    let added = 0
    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      const chunk = targets.slice(i, i + CONCURRENCY)
      progress(`${className} ${Math.min(i + CONCURRENCY, targets.length)}/${targets.length}`)
      const results = await Promise.all(chunk.map((t) => fetchRanker(key, t.character_name)))
      const fetchedAt = new Date().toISOString()
      results.forEach((result, index) => {
        if (!result) return
        const target = chunk[index]
        store.classes[className] = {
          ...store.classes[className],
          [target.character_name]: { ...result, rank: target.ranking, date, fetchedAt }
        }
        added++
      })
      await save(store)
    }
    return { added, targets: targets.length }
  }

  function validLimit(limit: unknown): number {
    const count = typeof limit === 'number' && Number.isInteger(limit) ? limit : 0
    if (count < 1 || count > 200) throw new Error('조회 인원은 1~200명입니다.')
    return count
  }

  async function run<T>(
    task: (key: string, store: HyperRankerStore) => Promise<T>,
    fallback: (store: HyperRankerStore, message: string) => T
  ): Promise<T> {
    const key = process.env.NEXON_API_KEY?.trim()
    if (!key) return fallback(await load(), 'API 키가 없습니다.')
    if (busy) return fallback(await load(), '이미 집계 중입니다.')
    busy = true
    try {
      return await task(key, await load())
    } finally {
      busy = false
    }
  }

  /** 한 직업 */
  async function collect(
    className: unknown,
    limit: unknown,
    progress: (text: string) => void
  ): Promise<HyperCollectResult> {
    if (!validClass(className)) throw new Error('잘못된 직업입니다.')
    const count = validLimit(limit)
    const done = (store: HyperRankerStore, added: number, message: string) => ({
      ...summarize(store, className),
      added,
      message
    })
    return run(
      async (key, store) => {
        try {
          const { added, targets } = await collectClass(store, className, count, key, progress)
          return done(store, added, `${added}명 추가(대상 ${targets}명)`)
        } catch (error) {
          return done(store, 0, `집계 실패: ${error instanceof Error ? error.message : '오류'}`)
        }
      },
      (store, message) => done(store, 0, message)
    )
  }

  /** 여러 직업을 차례로. 한 직업이 실패해도 다음 직업으로 넘어간다. */
  async function collectAll(
    classNames: unknown,
    limit: unknown,
    progress: (text: string) => void
  ): Promise<HyperCollectAllResult> {
    if (!Array.isArray(classNames) || !classNames.length || !classNames.every(validClass))
      throw new Error('잘못된 직업 목록입니다.')
    const count = validLimit(limit)
    return run(
      async (key, store) => {
        let added = 0
        const failed: string[] = []
        for (const [index, className] of classNames.entries()) {
          try {
            added += (
              await collectClass(store, className, count, key, (text) =>
                progress(`[${index + 1}/${classNames.length}] ${text}`)
              )
            ).added
          } catch {
            failed.push(className)
          }
        }
        return {
          added,
          failed,
          message:
            `${classNames.length}직업 · ${added}명 추가` +
            (failed.length ? ` · 실패 ${failed.length}직업(${failed.join(', ')})` : '')
        }
      },
      (_, message) => ({ added: 0, failed: [], message })
    )
  }
  return { summary, collect, collectAll }
}
