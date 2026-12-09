import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getAppPath: () => '/tmp' } }))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }))

const { isNewerTag, parseRelease } = await import('./wcr2-update')

describe('isNewerTag', () => {
  it('orders seotbeo tags by date and sequence', () => {
    expect(isNewerTag('m26111600', 'm26102401')).toBe(true)
    expect(isNewerTag('m26111601', 'm26111600')).toBe(true)
    expect(isNewerTag('m26111600', 'm26111600')).toBe(false)
    expect(isNewerTag('m26102401', 'm26111600')).toBe(false)
  })

  it('treats an unknown current version as outdated but never trusts a malformed candidate', () => {
    expect(isNewerTag('m26111600', null)).toBe(true)
    expect(isNewerTag('m26111600', 'custom')).toBe(true)
    expect(isNewerTag('v1.0', 'm26111600')).toBe(false)
  })
})

describe('parseRelease', () => {
  const release = {
    tag_name: 'm26111600',
    published_at: '2026-11-16T14:14:31Z',
    html_url: 'https://github.com/seotbeo/WzComparerR2/releases/tag/m26111600',
    assets: [
      { name: 'source.txt', size: 1, browser_download_url: 'https://example.invalid/source.txt' },
      {
        name: 'WCR2_seotbeo_m26111600.zip',
        size: 47220249,
        browser_download_url: 'https://example.invalid/WCR2_seotbeo_m26111600.zip',
        digest: 'sha256:f63e'
      }
    ]
  }

  it('picks the distribution zip and its digest', () => {
    expect(parseRelease(release)).toEqual({
      tag: 'm26111600',
      publishedAt: '2026-11-16T14:14:31Z',
      url: release.html_url,
      assetName: 'WCR2_seotbeo_m26111600.zip',
      assetUrl: 'https://example.invalid/WCR2_seotbeo_m26111600.zip',
      assetSize: 47220249,
      assetDigest: 'sha256:f63e'
    })
  })

  it('rejects releases without the zip or with an unexpected tag', () => {
    expect(() => parseRelease({ ...release, assets: [release.assets[0]] })).toThrow('배포 zip')
    expect(() => parseRelease({ ...release, tag_name: 'v2' })).toThrow('태그 형식')
  })
})
