import { expect, it } from 'vitest'

import { listSkillBonds, pickBondVersion } from './index'

it('picks the nearest bond file at or before the version', () => {
  const files = ['1.2.419', '1.2.421', '1.2.422']
  expect(pickBondVersion(files, '1.2.422')).toBe('1.2.422')
  expect(pickBondVersion(files, '1.2.420')).toBe('1.2.419')
  expect(pickBondVersion(files, '1.2.424')).toBe('1.2.422')
  expect(pickBondVersion(files, '1.2.417')).toBe('1.2.419')
})

it('serves mechanic mastery cores by version (1.2.422 remaster)', () => {
  const core = (v: string) =>
    listSkillBonds(v)
      .bonds.filter((b) => b.job === 'mechanic' && b.core?.startsWith('마스터리'))
      .map((b) => b.core)
  expect(core('1.2.419')).toContain('마스터리 · 매시브 파이어 : SPLASH-F VI / IRON-B VI')
  expect(core('1.2.422')).toContain('마스터리 · 매시브 파이어 : IRON-B VI')
})
