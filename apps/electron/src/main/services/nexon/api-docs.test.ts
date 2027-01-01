import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it } from 'vitest'

import { createApiDocsWatch } from './api-docs'

const base = 'https://openapi.nexon.com/static/api/maplestory/'
function page(fileName: string) {
  const data = {
    props: {
      pageProps: {
        categoryResult: [
          {
            id: 18,
            categoryName: '랭킹 정보 조회',
            language: [{ code: 'ko', fileName, fileUrl: base + fileName }]
          }
        ]
      }
    }
  }
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`
}
const yaml = (param: string) =>
  `paths:\n  /ranking/overall:\n    get:\n      parameters:\n        - name: ${param}\n          in: query\n`

it('처음은 기준만 저장하고, 파일 이름이 바뀌면 차이를 기록한다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'api-docs-'))
  let current = '18_ko_script20261022021131.yaml'
  const files: Record<string, string> = {
    '18_ko_script20261022021131.yaml': yaml('date'),
    '18_ko_script20270101000000.yaml': yaml('page')
  }
  const fetched: string[] = []
  const request = (async (url: string) => {
    fetched.push(url)
    return new Response(url.startsWith(base) ? files[url.slice(base.length)] : page(current))
  }) as unknown as typeof fetch
  const check = createApiDocsWatch(() => root, request)
  expect(await check()).toMatchObject({ status: 'ok', baseline: true, changes: [] })
  expect(await check()).toMatchObject({ status: 'ok', baseline: false, changes: [] })
  expect(fetched.filter((u) => u.startsWith(base))).toHaveLength(1)
  current = '18_ko_script20270101000000.yaml'
  const result = await check()
  expect(result).toMatchObject({
    status: 'ok',
    changes: [
      {
        category: '랭킹 정보 조회',
        kind: '변경',
        lines: ['+ GET /ranking/overall 매개변수 page', '- GET /ranking/overall 매개변수 date']
      }
    ]
  })
  const log = JSON.parse(await readFile(join(root, 'nexon', 'api-docs', 'changes.json'), 'utf8'))
  expect(log).toHaveLength(1)
})
