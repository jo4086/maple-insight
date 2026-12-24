// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { Select } from './Select'

function Harness({ onChange }: { onChange: (v: string) => void }) {
  const [value, setValue] = useState('a')
  return (
    <Select
      aria-label="테스트"
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
      options={[
        { value: 'a', label: '가' },
        { value: 'b', label: '나', disabled: true },
        { value: 'c', label: '다' }
      ]}
    />
  )
}

it('opens a listbox, skips disabled options with arrows, picks with Enter and closes on Escape', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const onChange = vi.fn()
  try {
    await act(async () => root.render(<Harness onChange={onChange} />))
    const box = host.querySelector<HTMLButtonElement>('[role="combobox"]')!
    expect(box.textContent).toBe('가')
    const key = (k: string) =>
      act(async () => box.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })))
    await key('ArrowDown')
    expect(box.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3)
    await key('ArrowDown') // 나(비활성)를 건너 다로
    await key('Enter')
    expect(onChange).toHaveBeenLastCalledWith('c')
    expect(box.textContent).toBe('다')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    // 마우스: 비활성 항목은 눌러도 바뀌지 않는다
    await act(async () => box.click())
    await act(async () => document.querySelectorAll<HTMLElement>('[role="option"]')[1].click())
    expect(onChange).toHaveBeenCalledTimes(1)
    await key('Escape')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
