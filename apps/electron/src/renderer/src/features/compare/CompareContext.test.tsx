// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { ContextPanel } from './CompareContext'
import { CompareDetailView } from './CompareDetailView'
import { ResultCard } from './CompareResult'
import { ReferenceLabels } from './reference-labels'

it('renders a native button for each ID next to the original value', () => {
  const label = '나이트워커 · 4차'
  const labels = new Map([[JSON.stringify({ field: 'jobID', id: '1412', deleted: true }), label]])
  const html = renderToStaticMarkup(
    <ReferenceLabels.Provider value={{ labels, select: vi.fn() }}>
      <ResultCard
        baseVersion="1.2.419"
        compareVersion="1.2.421"
        item={{ kind: 'delete', key: '1', record: { jobID: '1412' } }}
      />
    </ReferenceLabels.Provider>
  )
  expect(html).toMatch(/1412&quot;<button type="button".*나이트워커 · 4차<\/button>/)
})
it('shows advancements and per-file counts', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ContextPanel
        detail={{
          field: 'jobID',
          id: '1412',
          label: '나이트워커 · 4차',
          advancements: [{ jobId: '1412', name: '원본', stage: 4 }],
          counts: [{ filename: 'ms_skill.json', count: 3 }]
        }}
      />
    </MemoryRouter>
  )
  for (const value of [
    '나이트워커 · 4차',
    '4차 · 1412 · 원본',
    'ms_skill.json',
    '3건',
    '직업 정보 열기',
    '/class?jobId=1412'
  ])
    expect(html).toContain(value)
})
it('shows skill metadata and both common values', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ContextPanel
        detail={{
          field: 'skillID',
          id: '14121004',
          name: '쉐도우 스티치',
          jobId: '1412',
          jobLabel: '나이트워커 · 4차',
          maxLevel: '30',
          h: '스킬 설명',
          common: [{ name: 'damage', base: '100', compare: '200' }]
        }}
      />
    </MemoryRouter>
  )
  for (const value of [
    '쉐도우 스티치',
    'jobID 1412 · 나이트워커 · 4차',
    'maxLevel 30',
    '스킬 설명',
    'damage',
    '100',
    '200',
    '스킬 정보 열기',
    'skillId=14121004'
  ])
    expect(html).toContain(value)
})

it('opens the selected reference from a focusable label and clears the panel on file change', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    readCompareContext: vi.fn(async ({ detail }) => ({
      labels: ['직업 · 미분류'],
      detail: detail && { ...detail, label: '직업 · 미분류', advancements: [], counts: [] }
    }))
  })
  const result = {
    filename: 'ms_job.json',
    baseVersion: '1.2.3',
    compareVersion: '1.2.4',
    inputHash: 'hash',
    add: [{ jobID: '10' }],
    modify: [],
    delete: []
  }
  const render = (show: boolean) =>
    act(async () =>
      root.render(
        <MemoryRouter>
          <CompareDetailView
            selectionKey={show ? 'one' : 'two'}
            result={show ? result : null}
            isBusy={false}
            category="all"
            error=""
            notice=""
          />
        </MemoryRouter>
      )
    )
  try {
    await render(true)
    const button = host.querySelector('pre button') as HTMLButtonElement
    expect(button.textContent).toBe('직업 · 미분류')
    button.focus()
    expect(document.activeElement).toBe(button)
    await act(async () => button.click())
    expect(host.querySelector('aside a')?.getAttribute('href')).toBe(
      '/class?jobId=10&tab=unclassified'
    )
    await render(false)
    expect(host.querySelector('aside')?.textContent).toContain('jobID나 skillID를 누르면')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
