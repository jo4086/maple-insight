// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { SkillSourcePanel } from './SkillSourcePanel'

it('pins the close bar and jumps to the top or bottom when either end is hidden', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    skillGroupDetail: vi.fn().mockResolvedValue({
      skill: { skillID: '1', skillName: '테스트' },
      h: null,
      common: [],
      levels: [],
      maxLevel: 1
    })
  })
  const root = createRoot(host)
  const close = vi.fn()
  try {
    await act(async () =>
      root.render(
        <SkillSourcePanel
          version="1.2.421"
          skillId="1"
          open={[]}
          setOpen={() => {}}
          close={close}
        />
      )
    )
    // 닫기 줄만 스크롤 영역 밖에 고정하고, skillID·이름은 비교 패널처럼 스크롤 영역 맨 위에 있다.
    const bar = host.querySelector('[data-panel-bar]')!
    expect(bar.textContent).toBe('닫기')
    expect(bar.closest('.scroll-jump-body')).toBeNull()
    expect(host.querySelector('.scroll-jump-body')!.textContent).toContain('테스트')

    const box = host.querySelector<HTMLElement>('.scroll-jump-body')!
    const size = (scrollTop: number) => {
      Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 1000 })
      Object.defineProperty(box, 'clientHeight', { configurable: true, value: 400 })
      box.scrollTop = scrollTop
      box.dispatchEvent(new Event('scroll'))
    }
    await act(async () => size(0))
    expect(host.querySelector('[data-jump-top]')).toBeNull()
    expect(host.querySelector('[data-jump-bottom]')).not.toBeNull()
    await act(async () => size(300))
    expect(host.querySelector('[data-jump-top]')).not.toBeNull()
    expect(host.querySelector('[data-jump-bottom]')).not.toBeNull()
    await act(async () => host.querySelector<HTMLElement>('[data-jump-bottom]')!.click())
    expect(box.scrollTop).toBe(1000)
    await act(async () => size(600))
    expect(host.querySelector('[data-jump-bottom]')).toBeNull()
    await act(async () => host.querySelector<HTMLElement>('[data-jump-top]')!.click())
    expect(box.scrollTop).toBe(0)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
