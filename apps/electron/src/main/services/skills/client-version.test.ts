import { describe, expect, it } from 'vitest'

import {
  parsePatchDetails,
  parsePatcherLogVersion,
  patcherLogPathFromWzPath
} from './client-version'

describe('installed client version', () => {
  it('uses the first local timestamp and the last minor across New Year', () => {
    const log =
      '  12-31  23:59\r\n(00420_05 -> 00421_00)\r\n01-01  00:01\r\n\xC6\xD0 (00421_03 -> 00421_04)'
    expect(parsePatchDetails(log, new Date(2027, 0, 1))).toEqual({
      minor: 4,
      patchKind: 'minor',
      patchedAt: '2026-12-31'
    })
  })

  it.each([
    ['(00420_03 -> 00421_02)', 2],
    ['(00421_01 -> 00421_00)', 0],
    ['/Patch/00421/', null]
  ] as const)('classifies %s and falls back to modification date', (log, minor) => {
    expect(parsePatchDetails(log, new Date(2026, 10, 24))).toEqual({
      minor,
      patchedAt: '2026-11-24',
      patchKind: 'regular'
    })
  })

  it('reads the last patch URL from Patcher.log', () => {
    const log = [
      '\xC6\xD0\xC4\xA1 (00419_01 -> 00419_02)',
      '[URL] Patch : https://maplestory.dn.nexoncdn.co.kr/Patch/00419/',
      '\xC6\xD0\xC4\xA1 (00421_03 -> 00421_04)',
      '[URL] Patch : https://maplestory.dn.nexoncdn.co.kr/Patch/00421/'
    ].join('\r\n')
    expect(parsePatcherLogVersion(log)).toEqual({ server: 'live', version: '1.2.421' })
  })

  it('falls back to the patch step when no URL is logged', () => {
    expect(parsePatcherLogVersion('(00417_01 -> 00417_02)\r\n')).toEqual({
      server: 'live',
      version: '1.2.417'
    })
  })

  it('keeps unexpected test server patch numbers unmapped', () => {
    expect(parsePatcherLogVersion('/PatchT/02005/')).toEqual({
      server: 'test',
      version: null,
      patch: '2005'
    })
  })

  it('reads the test server patch without its leading test marker', () => {
    const log =
      '(01191_01 -> 01192_02)\r\n[URL] Patch : http://maplestory.dn.nexoncdn.co.kr/PatchT/01192/'
    expect(parsePatcherLogVersion(log)).toEqual({ server: 'test', version: '1.2.192' })
  })

  it('returns null when the log has no patch number', () => {
    expect(parsePatcherLogVersion('[Check Patcher] Patcher Size : 4286432')).toBeNull()
  })

  it('finds Patcher.log at the client root for posix and Windows paths', () => {
    expect(patcherLogPathFromWzPath('/mnt/d/Game/Maple/Data/Base/Base.wz')).toBe(
      '/mnt/d/Game/Maple/Patcher.log'
    )
    expect(patcherLogPathFromWzPath('D:\\Game\\Maple\\Data\\Base\\Base.wz')).toBe(
      'D:\\Game\\Maple\\Patcher.log'
    )
  })
})
