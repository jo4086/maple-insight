export type Gear = {
  id: number
  name: string
  category: string
  gearType: string
  cash: boolean
  props: Record<string, number>
  info: Record<string, unknown>
  desc?: string | null
  setItemId?: number | null
  options?: string[]
}
export type GearSet = {
  setItemId: number
  name: string
  completeCount: number
  itemIds: Record<string, { name: string | null; typeName: string | null; ids: number[] }>
  effects: Record<string, Record<string, number | string[]>>
}
type Values = Record<string, number | string>
export type ApiItem = {
  item_name: string
  item_equipment_slot: string
  item_equipment_part?: string
  item_icon?: string
  item_description?: string | null
  item_base_option?: Values
  item_total_option?: Values
  item_add_option?: Values
  item_starforce_option?: Values
  item_exceptional_option?: Values
  item_etc_option?: Values
  starforce?: string
  scroll_upgrade?: string
  scroll_upgradeable_count?: string
  scroll_resilience_count?: string
  cuttable_count?: string
  equipment_level_increase?: number
  special_ring_level?: number
  soul_name?: string | null
  soul_option?: string | null
  [key: `${'' | 'additional_'}potential_option_${string}`]: string | null | undefined
}
export type EquipmentRequest = { version: string; items: ApiItem[] }
export type EquipmentMatch = { gear: Gear | null; candidates: number; set: GearSet | null }
export type MatchEquipment = (request: EquipmentRequest) => Promise<EquipmentMatch[] | null>

const slots: Record<string, string> = {
  모자: 'cap',
  얼굴장식: 'faceAccessory',
  눈장식: 'eyeAccessory',
  귀고리: 'earrings',
  상의: 'coat',
  하의: 'pants',
  한벌옷: 'longcoat',
  신발: 'shoes',
  장갑: 'glove',
  망토: 'cape',
  반지: 'ring',
  펜던트: 'pendant',
  훈장: 'medal',
  벨트: 'belt',
  어깨장식: 'shoulderPad',
  '포켓 아이템': 'pocket',
  '기계 심장': 'machineHeart',
  뱃지: 'badge',
  엠블렘: 'emblem',
  '예비 특수 반지': 'ring',
  안드로이드: 'android'
}
const slotNames = new Map(Object.entries(slots).map(([key, value]) => [value, key]))
export function gearSlot(g: Gear) {
  if (g.gearType === 'ring') return '반지'
  if (g.gearType === 'shield' || g.gearType === 'katara' || Math.floor(g.id / 10000) === 135)
    return '보조무기'
  return slotNames.get(g.gearType) ?? (g.category === 'Weapon' ? '무기' : g.gearType)
}
const stats = [
  ['str', 'incSTR', 'STR'],
  ['dex', 'incDEX', 'DEX'],
  ['int', 'incINT', 'INT'],
  ['luk', 'incLUK', 'LUK'],
  ['all_stat', 'incAllStat', '올스탯', true],
  ['max_hp', 'incMHP', '최대 HP'],
  ['max_mp', 'incMMP', '최대 MP'],
  ['max_hp_rate', 'incMHPr', '최대 HP%', true],
  ['max_mp_rate', 'incMMPr', '최대 MP%', true],
  ['attack_power', 'incPAD', '공격력'],
  ['magic_power', 'incMAD', '마력'],
  ['armor', 'incPDD', '방어력'],
  ['speed', 'incSpeed', '이동속도'],
  ['jump', 'incJump', '점프력'],
  ['damage', 'damR', '데미지', true],
  ['boss_damage', 'bdR', '보스 몬스터 데미지', true],
  ['ignore_monster_armor', 'imdR', '몬스터 방어율 무시', true]
] as const
export function effectText(key: string, value: number | string[]) {
  if (key === 'activeSkill') return '세트 스킬 사용 가능'
  if (Array.isArray(value)) return value.join('\n')
  const stat = stats.find((s) => s[1] === key)
  const extra: Record<string, string> = {
    incMDD: '마법 방어력',
    incACC: '명중치',
    incEVA: '회피치',
    incPQEXPr: '파티 퀘스트 경험치',
    nbdR: '일반 몬스터 데미지'
  }
  return (
    (stat?.[2] ?? extra[key] ?? key) +
    ' ' +
    signed(value) +
    ((stat?.[3] && key !== 'incAllStat') || key === 'incPQEXPr' || key === 'nbdR' ? '%' : '')
  )
}
export function signed(n: number) {
  return n > 0 ? '+' + n : String(n)
}
const baseKeys = new Set([
  'str',
  'dex',
  'int',
  'luk',
  'attack_power',
  'magic_power',
  'boss_damage',
  'ignore_monster_armor'
])
export function matchGear(item: ApiItem, index: ReadonlyMap<string, Gear[]>) {
  const slot = item.item_equipment_slot.replace(/\d+$/, '')
  const base = item.item_base_option
  const tuc =
    Number(item.scroll_upgrade ?? 0) +
    Number(item.scroll_upgradeable_count ?? 0) +
    Number(item.scroll_resilience_count ?? 0)
  const matches = (index.get(item.item_name) ?? []).filter((g) => {
    if (slot === '무기' || slot === '보조무기') {
      if (gearSlot(g) !== slot) return false
    } else if (g.gearType !== slots[slot] && !(slot === '상의' && g.gearType === 'longcoat'))
      return false
    if (
      base?.base_equipment_level != null &&
      Number(base.base_equipment_level) !== (g.props.reqLevel ?? 0)
    )
      return false
    if (
      base &&
      stats.some(
        ([key, prop]) =>
          baseKeys.has(key) && base[key] != null && Number(base[key]) !== (g.props[prop] ?? 0)
      )
    )
      return false
    return tuc === (g.props.tuc ?? 0)
  })
  return { gear: matches[0] ?? null, candidates: matches.length }
}
const excluded = new Set([
  'machineEngine',
  'machineArms',
  'machineLegs',
  'machineBody',
  'machineTransistors',
  'dragonMask',
  'dragonPendant',
  'dragonWings',
  'dragonTail'
])
function prop(g: Gear, key: string) {
  return Number(g.info[key] ?? g.props[key] ?? 0)
}
export function gearCapability(g: Gear) {
  const tuc = g.props.tuc ?? 0
  const tier = [95, 108, 118, 128, 138].filter((level) => (g.props.reqLevel ?? 0) >= level).length
  const stars = prop(g, 'superiorEqp') ? [3, 5, 8, 10, 12, 15] : [5, 8, 10, 15, 20, 30]
  return {
    maxStar: !tuc || g.cash || prop(g, 'onlyUpgrade') || excluded.has(g.gearType) ? 0 : stars[tier],
    scroll: tuc > 0 && !prop(g, 'exceptUpgrade'),
    potential: prop(g, 'noPotential') ? 'none' : prop(g, 'fixedPotential') ? 'fixed' : 'available',
    exceptional: prop(g, 'Etuc') > 0,
    cuttable: prop(g, 'CuttableCount')
  }
}
export function tooltipModel(
  gear: Gear | null,
  api: ApiItem | null,
  set: GearSet | null,
  equippedSetCount = 0
) {
  const cap = gear && gearCapability(gear)
  const flag = (key: string) => (gear ? prop(gear, key) : 0)
  const stars = Number(api?.starforce ?? 0)
  const success = Number(api?.scroll_upgrade ?? 0)
  const cuts = Number(api?.cuttable_count ?? cap?.cuttable ?? 0)
  const job = gear?.props.reqJob ?? 0
  const speed =
    gear && !gear.cash
      ? (gear.props.attackSpeed ??
        (gearSlot(gear) === '무기' || gear.gearType === 'katara' ? 6 : 0))
      : 0
  const decrease = Number(
    api?.item_total_option?.equipment_level_decrease ??
      api?.item_add_option?.equipment_level_decrease ??
      0
  )
  const baseLevel = Number(api?.item_base_option?.base_equipment_level ?? gear?.props.reqLevel ?? 0)
  const lines = stats.flatMap(([key, prop, label, percent]) => {
    const total = Number(api ? (api.item_total_option?.[key] ?? 0) : (gear?.props[prop] ?? 0))
    const parts = [
      api?.item_base_option,
      api?.item_starforce_option,
      api?.item_etc_option,
      api?.item_add_option,
      api?.item_exceptional_option
    ].map((v) => Number(v?.[key] ?? 0))
    return total
      ? [
          {
            label,
            total,
            unit: percent && (api || prop !== 'incAllStat') ? '%' : '',
            parts: parts.slice(1).some(Boolean) ? parts : []
          }
        ]
      : []
  })
  const potentials = (['', 'additional_'] as const).map((prefix) => ({
    title: prefix ? '에디셔널 잠재능력' : '잠재능력',
    grade: api?.[`${prefix}potential_option_grade`],
    lines: api
      ? [1, 2, 3].map((n) => api[`${prefix}potential_option_${n}`]).filter(Boolean)
      : prefix
        ? []
        : (gear?.options ?? [])
  }))
  // Gear.IsGenesisWeapon / IsDestinyWeapon 및 1.2.422 ms_skill의 네 스킬 이름
  const setId = gear?.setItemId ?? gear?.props.setItemID ?? 0
  const skills =
    gear && gearSlot(gear) === '무기' && setId >= 886 && setId <= 890
      ? gear.props.reqLevel === 250
        ? ['초월 : 결전의 의지', '초월 : 불굴의 결의']
        : ['파괴의 얄다바오트', '창조의 아이온']
      : []
  const exceptional = Number(api?.item_exceptional_option?.exceptional_upgrade ?? 0)
  return {
    stars,
    maxStar: cap?.maxStar ?? stars,
    name:
      (api?.item_name ?? gear?.name ?? '') +
      (api?.special_ring_level ? ' Lv.' + api.special_ring_level : '') +
      (success ? ' (+' + success + ')' : ''),
    trade: flag('tradeBlock') ? '교환 불가' : flag('equipTradeBlock') ? '장착 시 교환 불가' : '',
    cuts: cuts === 255 ? 0 : cuts,
    icon: api?.item_icon,
    slot: api?.item_equipment_part ?? (gear ? gearSlot(gear) : api?.item_equipment_slot),
    jobs: gear
      ? ['초보자', '전사', '마법사', '궁수', '도적', '해적'].map((name, i) => ({
          name,
          enabled: i === 0 ? job <= 0 : job === 0 || (job !== -1 && !!(job & (1 << (i - 1))))
        }))
      : [],
    baseLevel,
    decrease,
    level: Math.max(0, baseLevel + (api?.equipment_level_increase ?? 0) - decrease),
    set,
    equippedSetCount,
    skills,
    speed: speed >= 2 && speed <= 9 ? 10 - speed : 0,
    lines,
    scroll:
      cap && !cap.scroll
        ? '주문서 강화 불가'
        : api
          ? `주문서 강화 ${success}회 (잔여 ${api.scroll_upgradeable_count ?? 0}회 · 복구 ${api.scroll_resilience_count ?? 0}회)`
          : gear
            ? `주문서 강화 가능 ${gear.props.tuc}회`
            : '',
    exceptional:
      cap?.exceptional || exceptional
        ? `익셉셔널 강화 ${exceptional}회` + (cap?.exceptional ? ' / ' + flag('Etuc') + '회' : '')
        : '',
    description: api?.item_description ?? gear?.desc,
    potentials,
    potential: cap?.potential,
    soul: [api?.soul_name, api?.soul_option].filter(Boolean),
    notes: [flag('only') ? '중복 소지 불가' : '', flag('onlyEquip') ? '중복 착용 불가' : ''].filter(
      Boolean
    )
  }
}
