import { expect, it } from 'vitest'

import { clampPanelWidth, MIN_PANEL_WIDTH, panelColumns } from './panel-split'

it('keeps one panel column wide enough and leaves the table at least 480px', () => {
  expect(clampPanelWidth(100, 1600)).toBe(MIN_PANEL_WIDTH)
  expect(clampPanelWidth(900, 1600)).toBe(900)
  expect(clampPanelWidth(1500, 1600)).toBe(1600 - 480)
  // 비교를 펴면 두 칸이 같은 폭이라 한 칸 최대는 반이다.
  expect(clampPanelWidth(900, 1600, 'expanded')).toBe((1600 - 480) / 2)
  expect(clampPanelWidth(1500, 1600, 'collapsed')).toBe(1600 - 480 - 32)
})

it('gives the same column width to the main and compare panels', () => {
  expect(panelColumns(560, 'single')).toBe(
    'minmax(480px,1fr) calc(max(280px, min(560px, (100% - 480px) / 1)) * 1 + 0px)'
  )
  expect(panelColumns(560, 'expanded')).toBe(
    'minmax(480px,1fr) calc(max(280px, min(560px, (100% - 480px) / 2)) * 2 + 0px)'
  )
  expect(panelColumns(560, 'collapsed')).toBe(
    'minmax(480px,1fr) calc(max(280px, min(560px, (100% - 512px) / 1)) * 1 + 32px)'
  )
})
