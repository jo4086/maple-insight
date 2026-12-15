import { describe, expect, it } from 'vitest'

import { clampBodyWidth, MIN_BODY_WIDTH } from './compare-split'

describe('clampBodyWidth', () => {
  it('keeps the body within its minimum and leaves room for the context panel', () => {
    expect(clampBodyWidth(100)).toBe(MIN_BODY_WIDTH)
    expect(clampBodyWidth(900, 1600)).toBe(900)
    expect(clampBodyWidth(1500, 1600)).toBe(1600 - 290 - 280)
  })

  it('never goes below the minimum even when the grid is narrow', () => {
    expect(clampBodyWidth(800, 900)).toBe(MIN_BODY_WIDTH)
  })
})
