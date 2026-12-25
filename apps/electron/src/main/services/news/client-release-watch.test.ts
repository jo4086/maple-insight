import { expect, it, vi } from 'vitest'

import { cdnPath, createClientReleaseWatch } from './client-release-watch'

type Db = Parameters<typeof createClientReleaseWatch>[0]['loadDb'] extends () => Promise<infer T>
  ? T
  : never

const row = (server: 'kms' | 'kmst', version: string, uploaded: string) => ({
  server,
  version,
  minor: 0,
  cdnPath: cdnPath(server, Number(version.split('.')[2])),
  cdnUploadedAt: new Date(uploaded),
  releasedOn: new Date(uploaded.slice(0, 10))
})

function setup(
  existing = [
    row('kms', '1.2.422', '2026-12-16T21:57:20Z'),
    row('kmst', '1.2.209', '2026-12-12T10:48:22Z')
  ]
) {
  const seeded: unknown[][] = []
  const db = {
    listClientReleases: vi.fn(async () => existing),
    clientReleaseKey: (r: { server: string; version: string; minor: number }) =>
      `${r.server}:${r.version}${r.minor ? `(${r.minor})` : ''}`,
    buildClientReleaseSeeds: vi.fn(
      (cdn: { server: string; version: string }[], notices: unknown[]) =>
        cdn.map((c) => ({
          server: c.server,
          version: c.version,
          minor: 0,
          releasedOn: c.version === '1.2.210' ? '2027-01-07' : '2026-12-12',
          pairedVersion: null,
          notices
        }))
    ),
    seedClientReleases: vi.fn(
      async (rows: { server: string; version: string; minor: number }[]) => {
        seeded.push(rows)
        return {
          inserted: rows
            .filter((r) => r.version === '1.2.210')
            .map((r) => `${r.server}:${r.version}`),
          filled: [],
          unchanged: [],
          differing: [],
          noticesInserted: 0
        }
      }
    )
  }
  return { db: db as unknown as Db, raw: db, seeded }
}

const notices = async () => ({
  status: 'ok' as const,
  notices: [
    {
      noticeId: 214,
      title: '클라이언트 1.2.210 릴리즈',
      url: 'https://x',
      date: '2027-01-07T00:00+09:00'
    }
  ],
  fetchedAt: 1
})

it('CDN 경로', () => {
  expect(cdnPath('kms', 423)).toBe('Patch/00423/00422to00423.patch')
  expect(cdnPath('kmst', 210)).toBe('PatchT/01210/01209to01210.patch')
})

it('다음 패치 파일이 있으면 넣고 새로 넣은 것만 돌려준다', async () => {
  const { db, raw } = setup()
  const request = vi.fn(async (url: string | URL | Request) =>
    String(url).endsWith('01209to01210.patch')
      ? new Response(null, {
          status: 200,
          headers: { 'last-modified': 'Thu, 07 Jan 2027 07:00:00 GMT' }
        })
      : new Response(null, { status: 403 })
  )
  const check = createClientReleaseWatch({
    loadDb: async () => db,
    liveNotices: notices,
    testNotices: notices,
    request: request as typeof fetch,
    now: () => new Date('2027-01-07T12:00:00Z')
  })
  expect(await check()).toEqual({
    status: 'ok',
    added: [
      {
        server: 'kmst',
        version: '1.2.210',
        minor: 0,
        releasedOn: '2027-01-07',
        pairedVersion: null
      }
    ]
  })
  expect(request).toHaveBeenCalledWith(
    'https://maplestory.dn.nexoncdn.co.kr/Patch/00423/00422to00423.patch',
    expect.objectContaining({ method: 'HEAD' })
  )
  const [cdn, noticeArg] = raw.buildClientReleaseSeeds.mock.calls[0]
  expect(cdn.map((c) => c.version)).toEqual(['1.2.422', '1.2.209', '1.2.210'])
  expect(noticeArg).toEqual([
    {
      source: 'openapi',
      noticeId: 214,
      title: '클라이언트 1.2.210 릴리즈',
      url: 'https://x',
      date: '2027-01-07'
    },
    {
      source: 'testworld',
      noticeId: 214,
      title: '클라이언트 1.2.210 릴리즈',
      url: 'https://x',
      date: '2027-01-07'
    }
  ])
})

it('오래된 기록은 다시 넣지 않고, 공지 실패는 건너뛰고, DB 실패 · 빈 기록은 오류', async () => {
  const { db, seeded } = setup()
  const none = async () => new Response(null, { status: 403 })
  const check = createClientReleaseWatch({
    loadDb: async () => db,
    liveNotices: async () => ({ status: 'no-key' }),
    testNotices: () => Promise.reject(new Error('x')),
    request: none as typeof fetch,
    now: () => new Date('2027-06-01T00:00:00Z')
  })
  expect(await check()).toEqual({ status: 'ok', added: [] })
  expect(seeded[0]).toEqual([])
  const empty = setup([])
  expect(
    await createClientReleaseWatch({
      loadDb: async () => empty.db,
      liveNotices: notices,
      testNotices: notices,
      request: none as typeof fetch
    })()
  ).toMatchObject({ status: 'error', message: expect.stringContaining('seed') })
  expect(
    await createClientReleaseWatch({
      loadDb: () => Promise.reject(new Error('no db')),
      liveNotices: notices,
      testNotices: notices
    })()
  ).toMatchObject({ status: 'error' })
})
