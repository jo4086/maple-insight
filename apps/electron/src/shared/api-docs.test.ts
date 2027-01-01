import { expect, it } from 'vitest'

import { diffDocs, parseCategories, type OpenApiDoc } from './api-docs'

it('문서 페이지에서 한국어 YAML 파일 목록을 읽는다', () => {
  const data = {
    props: {
      pageProps: {
        categoryResult: [
          {
            id: 18,
            categoryName: '랭킹 정보 조회',
            language: [
              {
                code: 'ko',
                fileName: '18_ko_script20261022021131.yaml',
                fileUrl:
                  'https://openapi.nexon.com/static/api/maplestory/18_ko_script20261022021131.yaml'
              },
              { code: 'en', fileName: 'x.yaml', fileUrl: 'https://example.com/x.yaml' }
            ]
          },
          // 주소가 다르면 버린다
          {
            id: 1,
            categoryName: '이상',
            language: [
              { code: 'ko', fileName: '1_ko_script20260101000000.yaml', fileUrl: 'https://evil/x' }
            ]
          }
        ]
      }
    }
  }
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`
  expect(parseCategories(html)).toEqual([
    {
      id: 18,
      name: '랭킹 정보 조회',
      fileName: '18_ko_script20261022021131.yaml',
      fileUrl: 'https://openapi.nexon.com/static/api/maplestory/18_ko_script20261022021131.yaml'
    }
  ])
  expect(() => parseCategories('<html></html>')).toThrow()
})

it('경로 · 매개변수 · enum · 응답 필드 차이를 줄로 만든다', () => {
  const doc = (extra: { enum: string[]; field: string; path?: string }): OpenApiDoc => ({
    paths: {
      '/ranking/overall': {
        get: {
          parameters: [
            { name: 'x-nxopen-api-key', in: 'header' },
            { name: 'class', in: 'query', schema: { type: 'string', enum: extra.enum } }
          ],
          responses: {
            '200': {
              content: { 'application/json': { schema: { $ref: '#/components/schemas/R' } } }
            }
          }
        }
      },
      ...(extra.path ? { [extra.path]: { get: {} } } : {})
    },
    components: {
      schemas: {
        R: {
          type: 'object',
          properties: {
            ranking: {
              type: 'array',
              items: { type: 'object', properties: { [extra.field]: { type: 'string' } } }
            }
          }
        }
      }
    }
  })
  const lines = diffDocs(
    doc({ enum: ['전사-히어로'], field: 'character_name' }),
    doc({ enum: ['전사-히어로', '레테-전체 전직'], field: 'character_id', path: '/ranking/new' })
  )
  expect(lines).toEqual([
    '+ API GET /ranking/new',
    '+ GET /ranking/overall class 값 레테-전체 전직',
    '+ GET /ranking/overall 응답 ranking[].character_id',
    '- GET /ranking/overall 응답 ranking[].character_name'
  ])
})
