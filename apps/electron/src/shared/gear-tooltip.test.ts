import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

import { gearCapability, matchGear, tooltipModel, type Gear } from './gear-tooltip'

const gear: Gear = {
  id: 1,
  name: '모자',
  category: 'Cap',
  gearType: 'cap',
  cash: false,
  props: { reqLevel: 118, tuc: 1, incSTR: 1 },
  info: {}
}
it('이름과 부위, 기본 스탯, 주문서 합계를 모두 비교한다', () => {
  const item = {
    item_name: '모자',
    item_equipment_slot: '모자',
    item_base_option: { str: '1' },
    scroll_resilience_count: '1'
  }
  const index = new Map([['모자', [{ ...gear, gearType: 'ring' }, gear, gear]]])
  expect(matchGear(item, index)).toEqual({ gear, candidates: 2 })
  expect(matchGear({ ...item, item_base_option: { str: 0 } }, index).gear).toBeNull()
})
it('슈페리얼과 강화 제외 플래그를 적용한다', () => {
  expect(
    gearCapability({ ...gear, info: { superiorEqp: 1, exceptUpgrade: 1, noPotential: 1 } })
  ).toMatchObject({ maxStar: 10, scroll: false, potential: 'none' })
  for (const gearType of ['machineArms', 'dragonMask'])
    expect(gearCapability({ ...gear, gearType }).maxStar).toBe(0)
})
it('직업 마스크와 기본 옵션, API 분해 순서를 유지한다', () => {
  const model = tooltipModel(gear, null, null)
  expect(model.jobs.every((j) => j.enabled)).toBe(true)
  expect(model.lines[0].total).toBe(1)
  for (const [reqJob, names] of [
    [-1, ['초보자']],
    [9, ['전사', '도적']]
  ] as const) {
    expect(
      tooltipModel({ ...gear, props: { reqJob } }, null, null)
        .jobs.filter((j) => j.enabled)
        .map((j) => j.name)
    ).toEqual(names)
  }
  const api = tooltipModel(
    null,
    {
      item_name: '모자',
      item_equipment_slot: '모자',
      item_total_option: { str: 67 },
      item_base_option: { str: 0 },
      item_starforce_option: { str: 39 },
      item_etc_option: { str: 7 },
      item_add_option: { str: 20 },
      item_exceptional_option: { str: 1 }
    },
    null
  )
  expect(api.lines[0].parts).toEqual([0, 39, 7, 20, 1])
})
const path = '../../data/production/1.2.422/json/equipment.json'
it.skipIf(!existsSync(path))('1.2.422 실데이터 장비를 구분하고 상한을 계산한다', () => {
  const rows: Gear[] = JSON.parse(readFileSync(path, 'utf8'))
  const name = '데스티니 세이버'
  const index = new Map([[name, rows.filter((g) => g.name === name)]])
  for (const [scroll_upgrade, id] of [
    ['8', 1302373],
    ['9', 1302376]
  ] as const) {
    expect(
      matchGear({ item_name: name, item_equipment_slot: '무기', scroll_upgrade }, index).gear?.id
    ).toBe(id)
  }
  expect(gearCapability(rows.find((g) => g.id === 1132308)!).exceptional).toBe(true)
  expect(gearCapability(rows.find((g) => g.cash && g.gearType === 'cap')!).maxStar).toBe(0)
  expect(gearCapability(rows.find((g) => g.name === '앱솔랩스 시프캡')!).maxStar).toBe(30)
})
