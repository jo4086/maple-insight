import { expect, it, vi } from 'vitest'

vi.stubGlobal('window', { api: {} })

import { firstSentence } from './skill-detail-cache'

it('keeps only the first sentence for core summaries', () => {
  expect(
    firstSentence('공격 시 일정 확률로 적에게 에어프레임을 출격시킨다. 출격한 에어프레임은')
  ).toBe('공격 시 일정 확률로 적에게 에어프레임을 출격시킨다.')
  expect(firstSentence('최대 HP의 1.8% 회복한다.\\n추가로')).toBe('최대 HP의 1.8% 회복한다.')
  expect(firstSentence('마침표 없는 설명\\n둘째 줄')).toBe('마침표 없는 설명')
})
