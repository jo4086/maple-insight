import { expect, it } from 'vitest'

import {
  listSkillBonds,
  listSkillBondsWithDb,
  mergeDbBonds,
  pickBondVersion,
  type DbBondRows
} from './index'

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

it('rebuilds the same bonds and doc parts from DB rows (seed round trip) and adds screen assignments', () => {
  const json = listSkillBonds('1.2.422')
  const kind = (b: (typeof json.bonds)[number]) =>
    b.core?.startsWith('마스터리 · ')
      ? ('mastery' as const)
      : b.core?.startsWith('스킬 코어 · ')
        ? b.tier === 'fifth'
          ? ('fifth_skill' as const)
          : ('sixth_skill' as const)
        : ('enhance' as const)
  const db: DbBondRows = {
    bonds: json.bonds.map((b) => ({
      key: b.key,
      jobClassKey: b.job,
      tier: b.tier,
      kind: kind(b),
      status: b.status,
      title: b.core?.replace(/^(마스터리|스킬 코어) · /, '') ?? null,
      iconSkillIds: b.icons ?? [],
      members: b.members.map((m, position) => ({ ...m, position }))
    })),
    parts: json.sixthParts
      .filter((p) => p.source === 'doc')
      .flatMap((p) =>
        p.members.map((m, position) => ({
          jobClassKey: p.job,
          parentSkillId: p.parent,
          skillId: m.skillId,
          skillName: m.skillName,
          position
        }))
      ),
    fifthCores: [
      { jobClassKey: 'lete', skillId: '400021171', skillName: '체인 커맨드', position: 0 }
    ]
  }
  const merged = mergeDbBonds(json, db)
  expect(merged.origin).toBe('db')
  expect(merged.bonds).toEqual(json.bonds)
  const doc = (d: typeof json) =>
    d.sixthParts
      .filter((p) => p.source === 'doc')
      .map((p) => [p.job, p.parent, p.parentName, p.members.map((m) => m.skillId)])
      .sort()
  expect(doc(merged)).toEqual(doc(json))
  expect(merged.sixthParts.length).toBe(json.sixthParts.length)
  expect(merged.jobCores.lete.fifthSkill).toEqual(['400021171'])
})

it('falls back to the generated JSON when the DB cannot be read', async () => {
  const data = await listSkillBondsWithDb('1.2.422', () => Promise.reject(new Error('down')))
  expect(data.origin).toBe('json')
  expect(data.bonds.length).toBe(listSkillBonds('1.2.422').bonds.length)
})
