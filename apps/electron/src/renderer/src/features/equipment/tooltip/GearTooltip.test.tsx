import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import { tooltipModel, type GearSet } from '../../../../../shared/gear-tooltip'

import { GearTooltip, SetItemTooltip } from './GearTooltip'

it('기본 장비와 착용 중인 세트 효과를 표시한다', () => {
  const set: GearSet = {
    name: '세트',
    setItemId: 886,
    completeCount: 2,
    itemIds: { 1: { name: '검', typeName: '무기', ids: [1302373] } },
    effects: { 1: { incAllStat: 10 }, 2: { Option: ['데미지 +10%'] } }
  }
  const model = tooltipModel(
    {
      name: '검',
      id: 1302373,
      category: 'Weapon',
      gearType: 'ohSword',
      cash: false,
      props: { reqLevel: 250, tuc: 8, exceptUpgrade: 1 },
      info: {},
      setItemId: 886
    },
    null,
    set,
    1
  )
  model.potentials[0].grade = '레전드리'
  const html = renderToStaticMarkup(<GearTooltip model={model} candidates={2} />)
  expect(html).toContain('[L] 잠재능력 레전드리')
  expect(html).toContain('후보 2개')
  expect(html).toContain('주문서 강화 불가')
  expect(html).toContain('결전의 의지 사용 가능')
  expect(html.match(/★/g)).toHaveLength(30)
  const effects = renderToStaticMarkup(<SetItemTooltip set={set} ids={[1302373]} count={1} />)
  expect(effects).toContain('세트 (1/2)')
  expect(effects).toContain('올스탯 +10')
  expect(effects).toContain('데미지 +10%')
  expect(effects).toMatch(/text-slate-400[^>]*><strong[^>]*>2세트 효과/)
})
