import { expect, it } from 'vitest'

import { listParamsFor } from './view-memory'

it('keeps the last stage and core tab when moving to the skill list', () => {
  expect(listParamsFor('312', 'jobId=312&stage=6&core=mastery&skillId=3141000')).toBe(
    'jobId=312&stage=6&core=mastery&skillId=3141000'
  )
  const other = new URLSearchParams(listParamsFor('112', 'jobId=312&stage=6&skillId=3141000'))
  expect(other.get('jobId')).toBe('112')
  expect(other.get('stage')).toBe('6')
  expect(other.has('skillId')).toBe(false)
  expect(listParamsFor('112', '')).toBe('jobId=112')
})
