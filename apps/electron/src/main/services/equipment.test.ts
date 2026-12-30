import { existsSync } from 'node:fs'

import { expect, it } from 'vitest'

import {
  equipmentUiIcons,
  equipmentIcons,
  getEquipment,
  listEquipment,
  matchEquipment
} from './equipment'
const resolve = async (version: string) => ({ version, environment: 'production' })
it('장비 파일이 없으면 null을 반환한다', async () => {
  expect(await matchEquipment({ items: [], version: '1.2.0' }, '../../data', resolve)).toBeNull()
})
it.skipIf(!existsSync('../../data/production/1.2.422/json/set-items.json'))(
  '실제 세트의 누락된 이름을 채우고 요청 순서대로 반환한다',
  async () => {
    const result = await matchEquipment(
      {
        version: '1.2.422',
        items: [
          { item_name: '없음', item_equipment_slot: '모자' },
          { item_name: '몽환의 벨트', item_equipment_slot: '벨트', scroll_upgrade: '4' }
        ]
      },
      '../../data',
      resolve
    )
    expect(result?.[0].gear).toBeNull()
    expect(result?.[1].set?.itemIds['5'].name).toBe('몽환의 벨트')
  }
)
it('장비 목록이 없으면 null을 반환한다', async () => {
  expect(await listEquipment('../../data', '1.2.0', resolve)).toBeNull()
})
it('아이콘 요청 수와 ID를 검증한다', async () => {
  await expect(equipmentIcons('.', Array(201).fill(1))).rejects.toThrow()
  await expect(equipmentIcons('.', [1.2])).rejects.toThrow()
  await expect(equipmentIcons('.', ['../1' as unknown as number])).rejects.toThrow()
  expect(await equipmentIcons('.', [123])).toEqual({ 123: null })
})
it.skipIf(!existsSync('../../data/production/1.2.422/json/set-items.json'))(
  '장비 목록에는 요약만 담고 상세는 ID로 조회한다',
  async () => {
    const args = ['../../data', '1.2.422', resolve] as const
    const rows = await listEquipment(...args)
    expect(rows).toHaveLength(22251)
    expect(rows?.some((row) => row.gearType === '169')).toBe(false)
    expect(rows?.find((r) => r.id === 1004425)).toEqual({
      id: 1004425,
      name: '앱솔랩스 시프캡',
      category: 'Cap',
      gearType: 'cap',
      reqLevel: 160,
      reqJob: 8,
      cash: false,
      setItemId: expect.any(Number)
    })
    const detail = await getEquipment(1004425, ...args)
    expect(detail?.set?.setItemId).toBe(detail?.gear.setItemId)
    // 세트 ID -1(결속의 반지)이 실제로 있으므로 세트 없는 장비가 그 세트에 붙으면 안 된다
    expect((await getEquipment(1000000, ...args))?.set).toBeNull()
    expect((await getEquipment(1213021, ...args))?.set).toBeNull()
  }
)

it('UI 폴더가 없으면 빈 결과로 글자 대체를 허용한다', async () => {
  expect(await equipmentUiIcons('missing-equipment-icons')).toEqual({})
})
const iconRoot = '../../tools/maple-skill-extractor/output/equipment'
it.skipIf(!existsSync(iconRoot + '/ui/potential_title_legendary.png'))(
  '툴팁 그림을 확장자 없는 이름으로 제공한다',
  async () => {
    const icons = await equipmentUiIcons(iconRoot)
    for (const key of [
      'potential_title_legendary',
      'potential_detail_epic',
      'additionalPotential_normal',
      'starForce_star',
      'starForce_empty'
    ]) {
      expect(icons[key]).toMatch(/^data:image\/png;base64,/)
    }
  }
)
