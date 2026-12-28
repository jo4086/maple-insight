import { expect, it } from 'vitest'

import { characterUrl, endpoints, fileName, validFile, validName } from './character-search'
it('목록과 URL에 차수와 식별자를 인코딩한다', () => {
  expect(new Set(endpoints).size).toBe(35)
  expect(
    endpoints.filter((e) => e.startsWith('character/skill?')).map((e) => e.split('=')[1])
  ).toEqual(['0', '1', '1.5', '2', '2.5', '3', '4', 'hyperpassive', 'hyperactive', '5', '6'])
  expect(characterUrl(endpoints[22], 'a&b')).toBe(
    'https://open.api.nexon.com/maplestory/v1/character/skill?character_skill_grade=1.5&ocid=a%26b'
  )
  expect(new URL(characterUrl('id', '가')).searchParams.get('character_name')).toBe('가')
})
it('닉네임과 로컬 시각 파일 이름을 제한한다', () => {
  expect(validName('가a1234567890')).toBe(true)
  for (const name of ['', 123, 'a b', 'a'.repeat(13), '../', '🙂'])
    expect(validName(name)).toBe(false)
  const file = fileName('가1', new Date(2026, 0, 2, 3, 4, 5))
  expect(file).toBe('20260102-030405_가1.json')
  expect(validFile(file)).toBe(true)
  expect(validFile('../' + file)).toBe(false)
})
