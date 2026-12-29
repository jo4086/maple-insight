import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import {
  characterUrl,
  endpoints,
  fileName,
  summarize,
  validFile,
  validName,
  type Entry,
  type HistoryItem,
  type SearchResult,
  type Snapshot
} from '../../shared/character-search'

async function get(request: typeof fetch, url: string, key: string): Promise<Entry> {
  let status = 0
  try {
    const response = await request(url, {
      headers: { 'x-nxopen-api-key': key },
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    })
    status = response.status
    const body = await response.json()
    // 오류 본문 등에 인증 정보가 반사돼도 전달하지 않는다.
    const data = JSON.parse(
      JSON.stringify(body, (_, value) =>
        typeof value === 'string' ? value.replaceAll(key, '[redacted]') : value
      )
    )
    if (response.ok) return { status, data }
    const error = data?.error
    if (typeof error?.name === 'string' && typeof error.message === 'string')
      return { status, error: { name: error.name, message: error.message } }
  } catch {
    // 예외에는 요청 정보가 포함될 수 있다.
  }
  return { status, error: { name: 'RequestError', message: '응답을 가져오지 못했습니다.' } }
}

export function createCharacterService(
  userData: string,
  request = fetch,
  wait: (ms: number) => Promise<void> = delay,
  trash: (path: string) => Promise<void> = async () => {
    throw new Error('휴지통을 쓸 수 없습니다.')
  }
) {
  const dir = join(userData, 'character-search')
  let busy = false
  async function ensureDirectory(): Promise<void> {
    await mkdir(dir, { recursive: true })
    if (!(await lstat(dir)).isDirectory()) throw new Error('잘못된 저장 경로입니다.')
  }
  async function load(file: string): Promise<Snapshot> {
    const path = join(dir, file)
    if (!(await lstat(path)).isFile()) throw new Error('잘못된 파일입니다.')
    const result: Snapshot = JSON.parse(await readFile(path, 'utf8'))
    if (
      !validName(result.characterName) ||
      !Number.isFinite(Date.parse(result.fetchedAt)) ||
      typeof result.ocid !== 'string' ||
      !result.responses ||
      !Object.values(result.responses).every(
        (item) => item && typeof item.status === 'number' && ('data' in item || 'error' in item)
      )
    )
      throw new Error('잘못된 조회 결과입니다.')
    return result
  }
  async function read(file: unknown): Promise<Snapshot> {
    if (!validFile(file)) throw new Error('잘못된 파일 이름입니다.')
    await ensureDirectory()
    return load(file)
  }
  async function history(): Promise<HistoryItem[]> {
    await ensureDirectory()
    const items: HistoryItem[] = []
    for (const file of (await readdir(dir)).filter(validFile)) {
      try {
        items.push({ file, ...summarize(await load(file)) })
      } catch {
        continue
      }
    }
    return items.sort((a, b) => Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt))
  }
  async function search(
    characterName: unknown,
    progress: (text: string) => void
  ): Promise<SearchResult> {
    if (!validName(characterName))
      return { message: '닉네임은 한글·영문·숫자 1~12자로 입력하세요.' }
    if (busy) return { message: '이미 조회 중입니다.' }
    const key = process.env.NEXON_API_KEY?.trim()
    if (!key) return { message: 'API 키가 없습니다' }
    busy = true
    try {
      progress('ocid 조회 중')
      const id = await get(request, characterUrl('id', characterName), key)
      const ocid = 'data' in id ? (id.data as { ocid?: unknown } | null)?.ocid : null
      if (typeof ocid !== 'string' || !ocid.trim())
        return { message: '캐릭터 식별자를 조회하지 못했습니다.' }
      const responses: Snapshot['responses'] = {}
      for (const [index, endpoint] of endpoints.entries()) {
        await wait(250)
        progress(`${index + 1}/${endpoints.length} ${endpoint}`)
        const entry = await get(request, characterUrl(endpoint, ocid), key)
        responses[endpoint] = entry
        // basic이 실패하면 나머지도 빈 값이므로 호출을 멈추고 저장하지 않는다.
        if (endpoint === 'character/basic' && 'error' in entry)
          return {
            message: `character/basic 조회 실패(HTTP ${entry.status || '응답 없음'} ${entry.error.name}: ${entry.error.message}). 나머지 호출을 멈췄습니다.`
          }
      }
      const now = new Date()
      const snapshot = { characterName, ocid, fetchedAt: now.toISOString(), responses }
      await ensureDirectory()
      await writeFile(join(dir, fileName(characterName, now)), JSON.stringify(snapshot), {
        flag: 'wx',
        mode: 0o600
      })
      return { snapshot }
    } finally {
      busy = false
    }
  }
  async function remove(file: unknown): Promise<void> {
    if (!validFile(file)) throw new Error('잘못된 파일 이름입니다.')
    await ensureDirectory()
    const path = join(dir, file)
    if (!(await lstat(path)).isFile()) throw new Error('잘못된 파일입니다.')
    await trash(path)
  }
  return { search, history, read, remove }
}
