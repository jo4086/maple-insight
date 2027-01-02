import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { createApiNoticeWatch } from './api-notices'

const thread = (id: string) => ({
  threadId: id,
  headlineId: '2764',
  title: `공지 ${id}`,
  tags: ['업데이트'],
  release: 'ON',
  createDate: 1798657683,
  threadModifyDate: 1798657683
})

it('처음은 기준만 저장하고, 다음부터 새 공지 id를 돌려준다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'api-notices-'))
  let threads = [thread('2'), thread('1')]
  const request = (async () => new Response(JSON.stringify({ threads }))) as unknown as typeof fetch
  const check = createApiNoticeWatch(() => root, request)
  expect(await check()).toMatchObject({ status: 'ok', baseline: true, fresh: [] })
  expect(await check()).toMatchObject({ status: 'ok', baseline: false, fresh: [] })
  threads = [thread('3'), ...threads]
  const result = await check()
  expect(result).toMatchObject({ status: 'ok', fresh: ['3'] })
  expect(result.status === 'ok' && result.notices.map((n) => n.id)).toEqual(['3', '2', '1'])
  expect(await check()).toMatchObject({ fresh: [] })
})

it('실패는 오류 결과로 돌려준다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'api-notices-'))
  const request = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch
  expect(await createApiNoticeWatch(() => root, request)()).toMatchObject({ status: 'error' })
})
