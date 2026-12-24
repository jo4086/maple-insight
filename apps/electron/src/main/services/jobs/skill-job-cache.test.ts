import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import type { JobDataSnapshot } from '../../../shared/job-data'

import { readSkillJobCache, writeSkillJobCache } from './skill-job-cache'

const snapshot = (extra: Partial<JobDataSnapshot> = {}): JobDataSnapshot =>
  ({
    jobs: [],
    jobGroups: [{ classKey: 'hero', representativeJobId: '112' }],
    weaponTypes: [],
    drafts: [],
    taxonomy: { affiliation: [], race: [] },
    ...extra
  }) as unknown as JobDataSnapshot

describe('skill job cache', () => {
  it('saves only job groups and taxonomy per version', async () => {
    const root = await mkdtemp(join(tmpdir(), 'skill-jobs-'))
    expect(await readSkillJobCache(root, '1.2.422')).toBeNull()
    expect(await writeSkillJobCache(root, '1.2.422', snapshot())).toBe(true)
    expect(await readSkillJobCache(root, '1.2.422')).toEqual({
      jobGroups: [{ classKey: 'hero', representativeJobId: '112' }],
      taxonomy: { affiliation: [], race: [] }
    })
    expect(await readSkillJobCache(root, '1.2.421')).toBeNull()
  })

  it('does not save a fallback list', async () => {
    const root = await mkdtemp(join(tmpdir(), 'skill-jobs-'))
    expect(await writeSkillJobCache(root, '1.2.422', snapshot({ databaseFallback: true }))).toBe(
      false
    )
    expect(await writeSkillJobCache(root, '1.2.422', snapshot({ missingGameData: true }))).toBe(
      false
    )
    expect(await readSkillJobCache(root, '1.2.422')).toBeNull()
  })
})
