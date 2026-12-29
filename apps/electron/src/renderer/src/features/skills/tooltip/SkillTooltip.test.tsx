// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { SkillTooltip } from './SkillTooltip'

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it('shows on hover, compares levels with the wheel button and hides on leave', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const skillGroupDetail = vi.fn().mockResolvedValue({
    skill: { skillName: '테스트 스킬', maxLevel: '30' },
    h: { desc: '설명', h: '#damage%의 데미지로 공격' },
    common: [{ name: 'damage', value: '200+5*x' }],
    levels: [],
    maxLevel: 30
  })
  vi.stubGlobal('api', { skillGroupDetail })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(
      <SkillTooltip level={9} skillId="tooltip-test-1" version="1.2.422">
        <img alt="아이콘" />
      </SkillTooltip>
    )
  )
  const anchor = host.querySelector('[data-skill-tooltip]')!
  const fire = async (event: Event): Promise<void> => {
    await act(async () => {
      anchor.dispatchEvent(event)
    })
  }
  await fire(new MouseEvent('mouseover', { bubbles: true, clientX: 10, clientY: 10 }))
  await act(async () => Promise.resolve())
  const tooltip = (): HTMLElement | null => document.querySelector('[role="tooltip"]')
  expect(tooltip()?.textContent).toContain('[현재레벨 9]')
  expect(tooltip()?.textContent).toContain('245%의 데미지로 공격')

  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 1 })
  await fire(down)
  expect(down.defaultPrevented).toBe(true)
  expect(tooltip()?.textContent).toContain('[현재레벨 9 > 10]')
  expect(tooltip()?.textContent).toContain('245% > 250%')

  const up = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 })
  await fire(up)
  expect(up.defaultPrevented).toBe(true)
  expect(tooltip()?.textContent).toContain('[현재레벨 9 > 11]')
  await fire(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }))
  await fire(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }))
  expect(tooltip()?.textContent).toContain('[현재레벨 9 > 9]')

  await fire(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
  expect(tooltip()).toBeNull()

  // 다시 올리면 비교 없이 처음 레벨이다.
  await fire(new MouseEvent('mouseover', { bubbles: true, clientX: 10, clientY: 10 }))
  expect(tooltip()?.textContent).toContain('[현재레벨 9]')
  const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 })
  await fire(wheel)
  expect(wheel.defaultPrevented).toBe(false)
  await act(async () => root.unmount())
})
