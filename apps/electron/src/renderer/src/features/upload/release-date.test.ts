import { describe, expect, it } from 'vitest'

import {
  uploadDate,
  formatLocalDate,
  getReleaseDateDayCount,
  parseReleaseDate,
  serializeReleaseDate
} from './release-date'

describe('release date', () => {
  it('prefers the saved release date over the patch timestamp and warning', () => {
    const patch = { minor: 4, patchKind: 'minor' as const, patchedAt: '2026-11-24' }
    expect(uploadDate(patch)).toEqual({
      date: '2026-11-24',
      hint: '마이너 패치 4 날짜입니다. 정기 패치일과 다를 수 있으니 확인하세요.'
    })
    expect(uploadDate({ ...patch, savedReleasedOn: '2026-11-19' })).toEqual({
      date: '2026-11-19',
      hint: '이미 저장된 버전의 날짜입니다.'
    })
  })

  it('formats a date using local calendar values', () => {
    expect(formatLocalDate(new Date(2026, 9, 8, 23, 30))).toBe('2026-10-08')
  })

  it('handles leap years and serializes selected parts', () => {
    expect(getReleaseDateDayCount('2024', '2')).toBe(29)
    expect(getReleaseDateDayCount('2025', '2')).toBe(28)
    expect(serializeReleaseDate(parseReleaseDate('2026-10-08'))).toBe('2026-10-08')
  })
})
