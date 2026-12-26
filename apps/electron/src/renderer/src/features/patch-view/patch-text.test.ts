import { expect, it } from 'vitest'

import { descLines, noticeSegments } from './patch-text'

it('공지 줄의 이전 값과 새 값을 나눈다', () => {
  expect(
    noticeSegments({
      text: '데미지가 868%에서 1194%로 증가됩니다.',
      numbers: [{ from: '868%', to: '1194%' }]
    })
  ).toEqual([
    { text: '데미지가 ', kind: 'plain' },
    { text: '868%', kind: 'from' },
    { text: '에서 ', kind: 'plain' },
    { text: '1194%', kind: 'to' },
    { text: '로 증가됩니다.', kind: 'plain' }
  ])
  expect(noticeSegments({ text: '설명이 변경됩니다.', numbers: [] })).toEqual([
    { text: '설명이 변경됩니다.', kind: 'plain' }
  ])
})

it('설명의 \\n 표시를 줄로 나눈다', () => {
  expect(descLines('MP 10 소비\\n데미지 100%')).toEqual(['MP 10 소비', '데미지 100%'])
  expect(descLines(null)).toEqual([])
})
