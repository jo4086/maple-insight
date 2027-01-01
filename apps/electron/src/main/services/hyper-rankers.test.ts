import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, expect, it } from 'vitest'

import { createHyperRankerService, rankingDate } from './hyper-rankers'

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
let saved: string | undefined
beforeEach(() => {
  saved = process.env.NEXON_API_KEY
  process.env.NEXON_API_KEY = 'test-key'
})
afterEach(() => {
  if (saved === undefined) delete process.env.NEXON_API_KEY
  else process.env.NEXON_API_KEY = saved
})

it('랭킹 기준일은 KST 전날', () => {
  expect(rankingDate(new Date('2027-01-01T00:30:00+09:00'))).toBe('2026-12-31')
})

it('랭커의 하이퍼 패시브를 누적하고 이미 조회한 캐릭터는 건너뛴다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hyper-'))
  const urls: string[] = []
  const request = (async (input: URL) => {
    const url = new URL(input)
    urls.push(url.pathname)
    if (url.pathname.endsWith('/ranking/overall'))
      return json({
        ranking: [
          { ranking: 1, character_name: '가' },
          { ranking: 2, character_name: '나' }
        ]
      })
    if (url.pathname.endsWith('/id'))
      return json({ ocid: 'o-' + url.searchParams.get('character_name') })
    return json({
      character_skill: [
        { skill_name: '어드밴스드 콤보-리인포스', skill_level: 1 },
        { skill_name: '레이징 블로우-리인포스', skill_level: 0 }
      ]
    })
  }) as unknown as typeof fetch
  const service = createHyperRankerService(() => root, request)
  const first = await service.collect('전사-히어로', 1, () => {})
  expect(first).toMatchObject({ total: 1, added: 1, counts: { '어드밴스드 콤보-리인포스': 1 } })
  const second = await service.collect('전사-히어로', 5, () => {})
  expect(second).toMatchObject({ total: 2, added: 1 })
  const store = JSON.parse(await readFile(join(root, 'nexon', 'hyper-passives.json'), 'utf8'))
  expect(Object.keys(store.classes['전사-히어로'])).toEqual(['가', '나'])
  expect(urls.filter((u) => u.endsWith('/id'))).toHaveLength(2)
  await expect(service.collect('전사-없음', 1, () => {})).rejects.toThrow()
  // 여러 직업: 이미 조회한 히어로는 0명, 팔라딘은 2명
  const all = await service.collectAll(['전사-히어로', '전사-팔라딘'], 20, () => {})
  expect(all).toMatchObject({ added: 2, failed: [] })
})
