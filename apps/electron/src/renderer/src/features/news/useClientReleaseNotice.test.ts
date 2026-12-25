import { expect, it } from 'vitest'

import { releaseNotice } from './useClientReleaseNotice'

it('새 패치 알림 내용', () => {
  expect(
    releaseNotice({
      server: 'kmst',
      version: '1.2.210',
      minor: 0,
      releasedOn: '2027-01-07',
      pairedVersion: null
    })
  ).toEqual({
    kind: 'info',
    title: '테섭 1.2.210 패치가 나왔습니다',
    message: '2027-01-07',
    action: { label: '소식 보기', view: 'news' }
  })
  expect(
    releaseNotice({
      server: 'kms',
      version: '1.2.423',
      minor: 2,
      releasedOn: null,
      pairedVersion: '1.2.210'
    }).title
  ).toBe('본섭 1.2.423 마이너(2) 패치가 나왔습니다')
  expect(
    releaseNotice({
      server: 'kms',
      version: '1.2.423',
      minor: 0,
      releasedOn: '2027-01-14',
      pairedVersion: '1.2.210'
    }).message
  ).toBe('2027-01-14 · 짝: 테섭 1.2.210')
})
