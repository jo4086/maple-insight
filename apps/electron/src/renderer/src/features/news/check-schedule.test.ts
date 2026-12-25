import { expect, it } from 'vitest'

import { DEFAULT_INTERVAL, nextCheckDelay, THURSDAY_INTERVAL } from './check-schedule'

it('한국 시간 목요일에는 30분, 그 밖에는 3시간', () => {
  // 2026-12-24(목) 00:30 KST = 12-23 15:30 UTC
  expect(nextCheckDelay(new Date('2026-12-23T15:30:00Z'))).toBe(THURSDAY_INTERVAL)
  // 2026-12-24(목) 23:59 KST
  expect(nextCheckDelay(new Date('2026-12-24T14:59:00Z'))).toBe(THURSDAY_INTERVAL)
  // 2026-12-25(금) 00:00 KST
  expect(nextCheckDelay(new Date('2026-12-24T15:00:00Z'))).toBe(DEFAULT_INTERVAL)
  // 2026-12-23(수) 23:00 KST
  expect(nextCheckDelay(new Date('2026-12-23T14:00:00Z'))).toBe(DEFAULT_INTERVAL)
})
