import { describe, expect, it } from 'vitest'

import type { JobGroup } from '../../../../shared/job-data'

import { stageLabel, transcendentOf } from './skill-stage'

describe('초월자 스킬', () => {
  const zero = { classKey: 'zero' } as JobGroup
  const hero = { classKey: 'hero' } as JobGroup
  it('제로는 하이퍼 대신 초월자', () => {
    expect(stageLabel('hyper', zero)).toBe('초월자')
    expect(stageLabel('hyper', hero)).toBe('하이퍼')
    expect(stageLabel('hyper')).toBe('하이퍼')
    expect(transcendentOf(zero)).toContain('타임 리와인드')
    expect(transcendentOf(hero)).toBeNull()
  })
})
