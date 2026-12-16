import { expect, it } from 'vitest'

import { parseSkillMarkup } from './skill-markup'

const vars = new Set(['damage', 'cooltime', 'cr', 'time'])

it('splits variables, color spans and literal newlines', () => {
  expect(parseSkillMarkup('#c반전 카드# : #damage%\\n대기 #cooltime초', vars)).toEqual([
    { kind: 'text', text: '반전 카드', color: true },
    { kind: 'text', text: ' : ' },
    { kind: 'var', name: 'damage' },
    { kind: 'text', text: '%\n대기 ' },
    { kind: 'var', name: 'cooltime' },
    { kind: 'text', text: '초' }
  ])
})

it('prefers a known variable over the color tag and keeps variables inside color', () => {
  expect(parseSkillMarkup('#cr% #c#x개 증가#', vars)).toEqual([
    { kind: 'var', name: 'cr' },
    { kind: 'text', text: '% ' },
    { kind: 'var', name: 'x', color: true },
    { kind: 'text', text: '개 증가', color: true }
  ])
})

it('colors to the end when the span is not closed and keeps unknown marks', () => {
  expect(parseSkillMarkup('#c7레벨 : 증가', vars)).toEqual([
    { kind: 'text', text: '7레벨 : 증가', color: true }
  ])
  expect(parseSkillMarkup('# 표시', vars)).toEqual([{ kind: 'text', text: '# 표시' }])
})

it('treats literal \\r\\n and a lone \\r as one line break', () => {
  expect(parseSkillMarkup('#damage%\\r\\n받는 피해\\r감소', vars)).toEqual([
    { kind: 'var', name: 'damage' },
    { kind: 'text', text: '%\n받는 피해\n감소' }
  ])
})
