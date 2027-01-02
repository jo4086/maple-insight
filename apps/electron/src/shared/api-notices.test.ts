import { expect, it } from 'vitest'

import { apiNoticePageUrl, parseApiNotices } from './api-notices'

const thread = (over: Record<string, unknown> = {}) => ({
  threadId: '3615619',
  headlineId: '2764',
  title: '메이플스토리 Open API 조회 지연 안내',
  tags: ['수정'],
  release: 'ON',
  isDelete: false,
  createDate: 1798657683,
  threadModifyDate: 1798658242,
  ...over
})

it('메이플스토리 분류 공지만, 삭제 · 비공개 · 형식이 다른 항목은 뺀다', () => {
  const notices = parseApiNotices({
    threads: [
      thread(),
      thread({ threadId: '1', headlineId: '2763' }),
      thread({ threadId: '2', isDelete: true }),
      thread({ threadId: '3', release: 'OFF' }),
      thread({ threadId: 'x' })
    ]
  })
  expect(notices).toEqual([
    {
      id: '3615619',
      title: '메이플스토리 Open API 조회 지연 안내',
      tags: ['수정'],
      createdAt: new Date(1798657683000).toISOString(),
      modifiedAt: new Date(1798658242000).toISOString()
    }
  ])
  expect(apiNoticePageUrl('3615619')).toBe('https://openapi.nexon.com/ko/support/notice/3615619/')
})

it('목록이 없으면 형식 변경으로 본다', () => {
  expect(() => parseApiNotices({})).toThrow('형식')
})
