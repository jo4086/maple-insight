// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { SkillGroupsView } from './SkillGroupsView'

it('renders details on demand, groups selected candidates and reverses the saved revision', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const members = ['001', '002'].map((skillId, i) => ({
    skillId,
    jobId: String(i),
    skillName: '테스트'
  }))
  const row = {
    name: '테스트',
    kind: 'same',
    formulaCount: 1,
    invisibleCount: 1,
    jobCount: 2,
    members: members.map((m) => ({
      ...m,
      formula: 'x=3',
      jobName: '전사',
      invisible: m.jobId === '1'
    }))
  }
  const group = { name: row.name, key: 'g001', members, hidden: true, revision: 2 }
  const listSkillGroups = vi
    .fn()
    .mockResolvedValueOnce({
      groups: [],
      hidden: [],
      candidates: [row, { ...row, name: '다른 공식', kind: 'diff', formulaCount: 2 }]
    })
    .mockResolvedValue({ groups: [group], hidden: [], candidates: [] })
  const applySkillGroupChanges = vi
    .fn()
    .mockResolvedValueOnce({ groups: [group], changed: 1 })
    .mockResolvedValue({ groups: [], changed: 1 })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', { listSkillGroups, applySkillGroupChanges })
  async function click(label: string) {
    const button = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith(label)
    )
    expect(button).toBeDefined()
    await act(async () => button!.click())
  }
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.textContent).not.toContain('x=3')
    await click('펼치기')
    expect(host.textContent).toContain('x=3')
    await click('복사본 · 같은 공식 전체 선택')
    await click('묶고 숨기기')
    expect(applySkillGroupChanges).toHaveBeenCalledWith('1.2.421', {
      hideCreated: true,
      changes: { create: [{ name: row.name, members }] }
    })
    await click('되돌리기')
    expect(applySkillGroupChanges.mock.calls[1][1].changes.delete).toEqual([
      { key: 'g001', expectedRevision: 2 }
    ])
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
