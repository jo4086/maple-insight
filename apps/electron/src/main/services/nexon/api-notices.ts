import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import {
  apiNoticeListUrl,
  parseApiNotices,
  type ApiNotice,
  type ApiNoticeCheckResult
} from '../../../shared/api-notices'

type Store = { checkedAt: string; seen: string[]; notices: ApiNotice[] }

/**
 * 데이터 루트/nexon/api-notices.json에 본 공지 id와 마지막 목록을 둔다. 처음 실행은 기준만 저장한다.
 * 목록은 20개만 받는다(6시간마다 확인하므로 충분).
 */
export function createApiNoticeWatch(dataRoot: () => string, request: typeof fetch = fetch) {
  const file = () => join(dataRoot(), 'nexon', 'api-notices.json')
  let running: Promise<ApiNoticeCheckResult> | null = null
  async function check(): Promise<ApiNoticeCheckResult> {
    try {
      const response = await request(apiNoticeListUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(15_000)
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const notices = parseApiNotices(await response.json())
      const previous = await readFile(file(), 'utf8')
        .then((text) => JSON.parse(text) as Store)
        .catch(() => null)
      const seen = new Set(previous?.seen ?? [])
      const fresh = previous ? notices.filter((n) => !seen.has(n.id)).map((n) => n.id) : []
      notices.forEach((n) => seen.add(n.id))
      const checkedAt = new Date().toISOString()
      await mkdir(dirname(file()), { recursive: true })
      await writeFile(
        file() + '.tmp',
        JSON.stringify({ checkedAt, seen: [...seen], notices } satisfies Store, null, 1)
      )
      await rename(file() + '.tmp', file())
      return { status: 'ok', baseline: !previous, checkedAt, notices, fresh }
    } catch (error) {
      return {
        status: 'error',
        message:
          'Open API 공지를 확인하지 못했습니다: ' +
          (error instanceof Error ? error.message : '오류')
      }
    }
  }
  return () => (running ??= check().finally(() => (running = null)))
}
