import type { DetectedRelease, ReleaseCheckResult, UpdateResult } from '../../../shared/news'

/**
 * 새 패치 감지 · 기록(REQ005). 본섭 · 테섭 다음 CDN 패치 파일과 공지 목록(본섭 Open API · 테스트월드)을
 * DB 기록과 맞춰 새 패치만 넣는다. 있는 값은 덮어쓰지 않는다(seedClientReleases: 빈 열만 채움).
 * 입력 만들기(제목 분류 · 짝 · 운영기간)는 data-admin seed와 같은 `buildClientReleaseSeeds`를 쓴다.
 */
type ReleaseDb = Pick<
  typeof import('@maple/db/admin/client-release'),
  'listClientReleases' | 'seedClientReleases' | 'buildClientReleaseSeeds' | 'clientReleaseKey'
>
type CdnEntry = Parameters<ReleaseDb['buildClientReleaseSeeds']>[0][number]
type NoticeEntry = Parameters<ReleaseDb['buildClientReleaseSeeds']>[1][number]

const CDN = 'https://maplestory.dn.nexoncdn.co.kr'
/** 한 번에 앞으로 볼 패치 수(앱을 오래 안 켰을 때) */
const MAX_AHEAD = 5
/** 이 일수 안의 패치는 다시 넣어 본다(짝 · 운영기간처럼 나중에 생기는 값을 채우려고) */
const RECENT_DAYS = 60

const pad = (n: number) => String(n).padStart(5, '0')
export function cdnPath(server: 'kms' | 'kmst', patch: number): string {
  return server === 'kms'
    ? `Patch/${pad(patch)}/${pad(patch - 1)}to${pad(patch)}.patch`
    : `PatchT/${pad(1000 + patch)}/${pad(999 + patch)}to${pad(1000 + patch)}.patch`
}

const day = (value: Date | string | null) =>
  value === null ? null : (value instanceof Date ? value.toISOString() : value).slice(0, 10)

export function createClientReleaseWatch({
  loadDb,
  liveNotices,
  testNotices,
  request = fetch,
  now = () => new Date()
}: {
  loadDb: () => Promise<ReleaseDb>
  liveNotices: () => Promise<UpdateResult>
  testNotices: () => Promise<UpdateResult>
  request?: typeof fetch
  now?: () => Date
}) {
  async function probe(server: 'kms' | 'kmst', last: number): Promise<CdnEntry[]> {
    const found: CdnEntry[] = []
    for (let patch = last + 1; patch <= last + MAX_AHEAD; patch++) {
      const path = cdnPath(server, patch)
      const response = await request(`${CDN}/${path}`, {
        method: 'HEAD',
        signal: AbortSignal.timeout(10_000)
      })
      const lastModified = response.headers.get('last-modified')
      if (!response.ok || !lastModified) break
      found.push({ server, version: `1.2.${patch}`, path, lastModified })
    }
    return found
  }

  async function notices(
    source: 'openapi' | 'testworld',
    load: () => Promise<UpdateResult>
  ): Promise<NoticeEntry[]> {
    const result = await load().catch(() => undefined)
    if (result?.status !== 'ok') return []
    return result.notices.map((n) => ({
      source,
      noticeId: n.noticeId,
      title: n.title,
      url: n.url,
      date: n.date.slice(0, 10)
    }))
  }

  return async function check(): Promise<ReleaseCheckResult> {
    try {
      const db = await loadDb()
      const rows = await db.listClientReleases()
      const known = new Set(rows.map((r) => db.clientReleaseKey(r)))
      const cdn: CdnEntry[] = []
      const last = { kms: 0, kmst: 0 }
      for (const r of rows) {
        if (!r.cdnPath || !r.cdnUploadedAt || r.minor !== 0) continue
        const server = r.server as 'kms' | 'kmst'
        cdn.push({
          server,
          version: r.version,
          path: r.cdnPath,
          lastModified: r.cdnUploadedAt.toISOString()
        })
        last[server] = Math.max(last[server], Number(r.version.split('.')[2]))
      }
      // 기록이 비어 있으면 앞으로 볼 기준이 없다: seed(data-admin)부터 해야 한다
      if (!last.kms || !last.kmst)
        return { status: 'error', message: '패치 기록이 비어 있습니다. seed를 먼저 실행하세요.' }
      const [kms, kmst, live, test] = await Promise.all([
        probe('kms', last.kms),
        probe('kmst', last.kmst),
        notices('openapi', liveNotices),
        notices('testworld', testNotices)
      ])
      const since = new Date(now().getTime() - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10)
      const seeds = db
        .buildClientReleaseSeeds([...cdn, ...kms, ...kmst], [...live, ...test])
        .filter((s) => !known.has(db.clientReleaseKey(s)) || (s.releasedOn ?? '') >= since)
      const result = await db.seedClientReleases(seeds)
      const inserted = new Set(result.inserted)
      const added: DetectedRelease[] = seeds
        .filter((s) => inserted.has(db.clientReleaseKey(s)))
        .map((s) => ({
          server: s.server,
          version: s.version,
          minor: s.minor,
          releasedOn: day(s.releasedOn),
          pairedVersion: s.pairedVersion
        }))
      return { status: 'ok', added }
    } catch {
      return { status: 'error', message: '패치 기록을 확인하지 못했습니다. DB 연결을 확인하세요.' }
    }
  }
}
