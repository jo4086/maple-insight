import { expect, it, vi } from 'vitest'

vi.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }))
vi.mock('electron', () => ({ app: { getAppPath: () => '' } }))

import { skillSignatures } from './skill-image-reuse'

it('compares name and description rows only, ignoring balance numbers', () => {
  const build = (name: string, desc: string) =>
    skillSignatures([[{ skillID: '1', skillName: name }], [{ skillID: '1', desc }]])
  expect(build('오더 VI', 'a').get('1')).toBe(build('오더 VI', 'a').get('1'))
  expect(build('오더 VI', 'a').get('1')).not.toBe(build('오더 VI', 'b').get('1'))
  expect(build('오더 VI', 'a').get('1')).not.toBe(build('오더 VII', 'a').get('1'))
})
