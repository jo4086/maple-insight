// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'

import { EquipmentBrowser } from './EquipmentBrowser'

vi.mock('../../../app/WorkspaceContext', () => ({
  useWorkspace: () => ({ version: { currentVersion: '1.2.422' } })
}))
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('표시 행의 아이콘만 읽고 검색과 툴팁을 닫는다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(88)
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: 1000000 + i,
    name: '모자 ' + i,
    gearType: 'cap',
    category: 'Cap',
    cash: false,
    reqLevel: 0,
    setItemId: 1
  }))
  const equipmentIcons = vi.fn(async () => ({ 1000000: 'data:image/png;base64,AA==' }))
  const getEquipment = vi.fn(async () => ({ gear: { ...rows[0], props: {}, info: {} }, set: null }))
  vi.stubGlobal('api', {
    listEquipment: async () => rows,
    equipmentSetNames: async () => ({ 1: '앱솔랩스 세트' }),
    equipmentIcons,
    getEquipment
  })
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root.render(<EquipmentBrowser />))
  // 기본 탭은 무기다. 표본 모자를 보려고 방어구 탭으로 옮긴다.
  const armor = Array.from(container.querySelectorAll<HTMLElement>('[role=tab]')).find((t) =>
    t.textContent?.startsWith('방어구')
  )!
  await act(async () => armor.click())
  expect(equipmentIcons).toHaveBeenCalledWith([1000000, 1000001])
  const icon = container.querySelector('img')!
  await act(async () => {
    icon.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  expect(getEquipment).toHaveBeenCalledWith('1.2.422', 1000000)
  expect(document.querySelector('[role=tooltip] img')).toBeTruthy()
  act(() => {
    icon.closest('.overflow-auto')!.dispatchEvent(new Event('scroll'))
  })
  expect(document.querySelector('[role=tooltip]')).toBeNull()
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'f' }))
  })
  const input = container.querySelector('input')!
  expect(document.activeElement).toBe(input)
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      '1000009'
    )
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain('모자 9')
  expect(container.textContent).not.toContain('모자 0')
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  expect(input.value).toBe('')
  expect(document.activeElement).not.toBe(input)
  expect(container.textContent).toContain('모자 0')

  await act(async () => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '모자')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelectorAll('aside button')).toHaveLength(10)
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) {
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    })
  }
  expect(container.querySelector('[data-row="1000001"] button')).toBeTruthy()
  expect(localStorage.getItem('equipment-browser:recent')).toBe('["모자"]')
  const rowsShown = container.querySelectorAll('[data-row]')
  act(() => {
    rowsShown[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  })
  // 길게 누르기(450ms)가 지나야 행 선택 모드가 된다
  await act(() => new Promise((done) => setTimeout(done, 500)))
  act(() => {
    rowsShown[1].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    window.dispatchEvent(new MouseEvent('mouseup'))
  })
  expect(container.querySelectorAll('[aria-label="숨기기"]')).toHaveLength(2)
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[aria-label="숨기기"]')!.click()
  )
  expect(
    (JSON.parse(localStorage.getItem('equipment-browser:hidden')!) as number[]).sort()
  ).toEqual([1000000, 1000001])
  expect(container.querySelector('[data-row="1000000"]')).toBeNull()
  localStorage.removeItem('equipment-browser:hidden')
  localStorage.removeItem('equipment-browser:recent')
})
