import type { Gear, GearSet } from './gear-tooltip'

export type EquipmentRow = Pick<
  Gear,
  'id' | 'name' | 'category' | 'gearType' | 'cash' | 'setItemId'
> & { reqLevel: number; reqJob?: number }
export type EquipmentDetail = { gear: Gear; set: GearSet | null }
export type EquipmentApi = {
  listEquipment: (version: string) => Promise<EquipmentRow[] | null>
  equipmentSetNames: (version: string) => Promise<Record<number, string>>
  getEquipment: (version: string, id: number) => Promise<EquipmentDetail | null>
  equipmentUiIcons: () => Promise<Record<string, string>>
  equipmentIcons: (ids: number[]) => Promise<Record<number, string | null>>
}

// WzComparerR2 ItemStringHelper.GetGearTypeString
const names: Record<string, string> = {
  faceAccessory: '얼굴장식',
  eyeAccessory: '눈장식',
  earrings: '귀고리',
  pendant: '펜던트',
  belt: '벨트',
  medal: '훈장',
  shoulderPad: '어깨장식',
  cap: '모자',
  cape: '망토',
  coat: '상의',
  dragonMask: '드래곤 모자',
  dragonPendant: '드래곤 펜던트',
  dragonWings: '날개장식',
  dragonTail: '꼬리장식',
  glove: '장갑',
  longcoat: '한벌옷',
  machineEngine: '엔진',
  machineArms: '암',
  machineLegs: '레그',
  machineBody: '프레임',
  machineTransistors: '트랜지스터',
  pants: '하의',
  ring: '반지',
  shield: '방패',
  shoes: '신발',
  shiningRod: '샤이닝 로드',
  soulShooter: '소울 슈터',
  ohSword: '한손검',
  ohAxe: '한손도끼',
  ohBlunt: '한손둔기',
  dagger: '단검',
  katara: '블레이드',
  magicArrow: '마법화살',
  card: '카드',
  orb: '오브',
  novaMarrow: '용의 정수',
  soulBangle: '소울링',
  mailin: '매그넘',
  cane: '케인',
  wand: '완드',
  staff: '스태프',
  thSword: '두손검',
  thAxe: '두손도끼',
  thBlunt: '두손둔기',
  spear: '창',
  polearm: '폴암',
  bow: '활',
  crossbow: '석궁',
  throwingGlove: '아대',
  knuckle: '너클',
  gun: '건',
  android: '안드로이드',
  machineHeart: '기계 심장',
  pickaxe: '채광 도구',
  shovel: '약초채집 도구',
  pocket: '포켓 아이템',
  dualBow: '듀얼 보우건',
  handCannon: '핸드캐논',
  badge: '뱃지',
  emblem: '엠블렘',
  soulShield: '소울실드',
  demonShield: '포스실드',
  petEquip: '펫장비',
  taming: '길들인 몬스터',
  taming2: '길들인 몬스터',
  tamingChair: '길들인 몬스터',
  saddle: '안장',
  swordZB: '대검',
  swordZL: '태도',
  heroMedal: '메달',
  rosario: '로자리오',
  chain: '쇠사슬',
  book1: '마도서',
  book2: '마도서',
  book3: '마도서',
  bowMasterFeather: '화살깃',
  crossBowThimble: '활골무',
  shadowerSheath: '단검용 검집',
  nightLordPoutch: '부적',
  viperWristband: '리스트밴드',
  captainSight: '조준기',
  connonGunPowder: '화약통',
  connonGunPowder2: '화약통',
  aranPendulum: '무게추',
  evanPaper: '문서',
  battlemageBall: '마법구슬',
  wildHunterArrowHead: '화살촉',
  cygnusGem: '보석',
  controller: '컨트롤러',
  foxPearl: '여우 구슬',
  chess: '체스피스',
  powerSource: '파워소스',
  energySword: '에너지소드',
  desperado: '데스페라도',
  espLimiter: 'ESP 리미터',
  GauntletBuster: '건틀렛 리볼버',
  ExplosivePill: '장약',
  chain2: '체인',
  magicGauntlet: '매직 건틀렛',
  transmitter: '무기 전송장치',
  magicWing: '매직윙',
  pathOfAbyss: '패스 오브 어비스',
  relic: '렐릭',
  ancientBow: '에인션트 보우',
  handFan: '부채',
  fanTassel: '선추',
  tuner: '튜너',
  bracelet: '브레이슬릿',
  breathShooter: '브레스 슈터',
  weaponBelt: '웨폰 벨트',
  ornament: '노리개',
  chakram: '차크람',
  hexSeeker: '헥스시커',
  longSword: '장검',
  sacredJewel: '여의보주',
  arcaneSymbol: '아케인 심볼',
  authenticSymbol: '어센틱심볼',
  grandAuthenticSymbol: '그랜드 어센틱심볼',
  // 위컴알에서 이름을 생략하는 타입은 목록에서 구분할 수 있게 표시한다.
  bit: '비츠',
  171: '프라임 어센틱심볼',
  magicQuill: '마법깃펜',
  barehand: '맨손',
  hourGlass: '아워글라스',
  cashWeapon: '캐시 무기',
  160: '스킬명 효과',
  carta: '카르트',
  equipBag: '장비 가방'
}
export const groups = ['무기', '방어구', '캐시'] as const
export type Group = (typeof groups)[number]
const armor = new Set(['Cap', 'Coat', 'Longcoat', 'Pants', 'Shoes', 'Glove', 'Cape'])
const accessories = new Set(['Accessory', 'Ring', 'ArcaneForce', 'AuthenticForce'])
// Gear.IsSubWeapon은 장비 ID가 아닌 GearType의 135xxx 열거값을 검사한다.
// 위컴알 Gear.IsDoubleHandWeapon(타입 140~149, 152~159, boxingCannon, chakram)의 이름
const doubleHandWeapons = new Set([
  'thSword',
  'thAxe',
  'thBlunt',
  'spear',
  'polearm',
  'bow',
  'crossbow',
  'throwingGlove',
  'knuckle',
  'gun',
  'dualBow',
  'handCannon',
  'katana',
  'fan',
  'swordZB',
  'swordZL',
  'GauntletBuster',
  'ancientBow',
  'boxingCannon',
  'chakram'
])
const subWeapons = new Set([
  'katara',
  'demonShield',
  'soulShield',
  'magicArrow',
  'card',
  'heroMedal',
  'rosario',
  'chain',
  'book1',
  'book2',
  'book3',
  'bowMasterFeather',
  'crossBowThimble',
  'shadowerSheath',
  'nightLordPoutch',
  'box',
  'orb',
  'novaMarrow',
  'soulBangle',
  'mailin',
  'kodachi',
  'whistle',
  'boxingClaw',
  'kodachi2',
  'whistle2',
  'boxingSky',
  'compass',
  'viperWristband',
  'captainSight',
  'connonGunPowder',
  'aranPendulum',
  'evanPaper',
  'battlemageBall',
  'wildHunterArrowHead',
  'cygnusGem',
  'connonGunPowder2',
  'controller',
  'foxPearl',
  'chess',
  'transmitter',
  'ExplosivePill',
  'magicWing',
  'pathOfAbyss',
  'relic',
  'fanTassel',
  'bracelet',
  'weaponBelt',
  'ornament',
  'hexSeeker',
  'sacredJewel'
])
export function classifyEquipment({
  category,
  gearType,
  cash
}: Pick<Gear, 'id' | 'category' | 'gearType' | 'cash'>) {
  const group: Group | '장신구' | '기타' = cash
    ? '캐시'
    : category === 'Weapon' || category === 'Shield'
      ? '무기'
      : armor.has(category)
        ? '방어구'
        : accessories.has(category)
          ? '장신구'
          : '기타'
  const sub = category === 'Shield' || subWeapons.has(gearType) || /^135\d{3}$/.test(gearType)
  return {
    group,
    weapon:
      group === '무기'
        ? sub
          ? '보조무기'
          : doubleHandWeapons.has(gearType)
            ? '두손무기'
            : '한손무기'
        : null,
    kind: names[gearType] ?? gearType
  }
}

export const setFamilies = [
  // 타일런트는 세트가 없어 이름(「타일런트 」)으로 고른다
  ['타일런트', ''],
  ['루타비스', '루타비스 세트'],
  ['도전자', '도전자의 장비 세트'],
  ['앱솔랩스', '앱솔랩스 세트'],
  ['아케인셰이드', '아케인셰이드 세트'],
  ['에테르넬', '에테르넬 세트']
] as const
export type SetFamily = (typeof setFamilies)[number][0]

export function equipmentFamily(
  row: EquipmentRow,
  setName = '',
  classification = classifyEquipment(row)
): SetFamily | null {
  if (!row.name?.trim() || row.cash || row.gearType === '169') return null
  // 세트 계열은 무기 · 방어구 · 장신구(어깨장식 등) 모두에 붙는다. 세트 없는 제네시스 · 데스티니 무기는 에테르넬로 본다.
  if (
    classification.weapon &&
    classification.weapon !== '보조무기' &&
    /^(봉인된 제네시스|제네시스|데스티니) /.test(row.name)
  )
    return '에테르넬'
  if (row.name.startsWith('타일런트 ')) return '타일런트'
  return setFamilies.find(([, prefix]) => prefix && setName.startsWith(prefix))?.[0] ?? null
}

export function isMainEquipment(
  row: EquipmentRow,
  setName = '',
  classification = classifyEquipment(row),
  family = equipmentFamily(row, setName, classification)
) {
  if (!row.name?.trim() || row.cash || row.gearType === '169') return false
  const { group, weapon } = classification
  if (group === '기타') return ['android', 'machineHeart'].includes(row.gearType)
  if (group === '장신구' || weapon === '보조무기') return row.reqLevel >= 100
  return family !== null
}

/** 착용 직업 비트(WZ reqJob). 0은 공용, -1은 초보자 전용이다. */
export const jobBits = [
  ['전사', 1],
  ['마법사', 2],
  ['궁수', 4],
  ['도적', 8],
  ['해적', 16]
] as const
export type JobName = (typeof jobBits)[number][0]
/** 선택한 직업 중 하나라도 착용할 수 있으면 참. 공용 · 초보자 장비(reqJob ≤ 0)는 늘 보인다. */
export function matchesJobs(reqJob: number | undefined, jobs: readonly JobName[]) {
  if (!reqJob || reqJob <= 0) return true
  return jobBits.some(([name, bit]) => jobs.includes(name) && (reqJob & bit) !== 0)
}
