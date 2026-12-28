import { expect, it } from 'vitest'

import { validateStatRequest } from './skill-stats'

it('스킬 목록 요청의 키, 버전, ID와 길이를 검사한다', () => {
  const request = { version: '1.2.422', skillIds: ['1100000'] }
  expect(validateStatRequest(request)).toEqual(request)
  for (const invalid of [
    null,
    { ...request, path: 'x' },
    { ...request, version: '../422' },
    ...[[], ['../'], [1], Array(501).fill('1')].map((skillIds) => ({ ...request, skillIds }))
  ])
    expect(() => validateStatRequest(invalid)).toThrow()
})
