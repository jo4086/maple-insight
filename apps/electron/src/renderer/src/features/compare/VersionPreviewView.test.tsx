// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, it, vi } from 'vitest'

import { viewFromPath } from '../../routes/paths'
import { navigation } from '../navigation/model'

import { VersionPreviewView } from './VersionPreviewView'

function Location() {
  return <output>{useLocation().search}</output>
}

it('places preview after comparison in version management', () => {
  expect(navigation.find((item) => item.label === '버전 관리')).toMatchObject({
    children: [
      { id: 'version-list' },
      { id: 'compare' },
      { id: 'version-preview', label: '미리보기' }
    ]
  })
  expect(viewFromPath('/version-preview')).toBe('version-preview')
})

it.each([
  ['', '1.2.2', 'ms_job.json'],
  ['?version=1.2.1&file=ms_skillLevel.json', '1.2.1', 'ms_skillLevel.json']
])('renders and synchronizes preview %s', async (search, version, file) => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const readPreview = vi.fn(async () => ({ total: 1, page: 1, items: [{ jobID: '2' }] }))
  const readCompareContext = vi.fn(async () => ({ labels: ['Mage · 미분류'] }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listPreviewFiles: async () => ['ms_skillLevel.json', 'ms_job.json'],
    readPreview,
    readCompareContext
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/version-preview' + search]}>
          <VersionPreviewView versions={['1.2.1', '1.2.2']} currentVersion="1.2.2" />
          <Location />
        </MemoryRouter>
      )
    )
    expect(host.querySelector('output')?.textContent).toBe('?version=' + version + '&file=' + file)
    expect(host.querySelector('article button')?.textContent).toBe('Mage · 미분류')
    expect(readCompareContext).toHaveBeenCalledWith(
      expect.objectContaining({ baseVersion: version, compareVersion: version })
    )
    const [versions, files] = host.querySelectorAll('select')
    await act(async () => {
      files.selectedIndex = 1 - files.selectedIndex
      files.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => {
      versions.selectedIndex = 1 - versions.selectedIndex
      versions.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.querySelector('output')?.textContent).toBe(
      '?version=' + versions.value + '&file=' + files.value
    )
    expect(readPreview).toHaveBeenLastCalledWith({
      version: versions.value,
      filename: files.value,
      page: 1,
      pageSize: 10,
      query: ''
    })
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
