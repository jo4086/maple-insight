import type { NewWeaponType, WeaponTypeOption } from './job-data'

const NEW_WEAPON_TYPE_FIELDS = [
  'key',
  'category',
  'part',
  'englishName',
  'classGroupKeys',
  'handType',
  'weaponConstant'
] as const

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasExactFields(value: Record<string, unknown>, fields: readonly string[]): boolean {
  const keys = Object.keys(value)
  return keys.length === fields.length && keys.every((key) => fields.includes(key))
}

export function assertString(
  value: unknown,
  field: string,
  maximum: number,
  required = false
): string {
  if (
    typeof value !== 'string' ||
    value.length > maximum ||
    (required && value.trim().length === 0)
  )
    throw new Error(`Invalid job draft field: ${field}`)
  return value
}

export function assertStringArray(value: unknown, field: string, maximumItems = 20): string[] {
  if (!Array.isArray(value) || value.length > maximumItems)
    throw new Error(`Invalid job draft field: ${field}`)
  const values = Array.from(value, (item) => assertString(item, field, 100, true))
  if (new Set(values).size !== values.length) throw new Error(`Duplicate job draft value: ${field}`)
  return values
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const weaponClassGroups = [
  { key: 'warrior', label: '전사' },
  { key: 'mage', label: '마법사' },
  { key: 'archer', label: '궁수' },
  { key: 'thief', label: '도적' },
  { key: 'pirate', label: '해적' }
] as const

const CLASS_GROUP_KEYS = new Set<string>(weaponClassGroups.map(({ key }) => key))

function normalizedPart(part: string): string {
  return part.replace(/\s+/gu, '')
}

export function validateNewWeaponType(value: unknown, allowAvailability = false): NewWeaponType {
  if (
    !isObject(value) ||
    !hasExactFields(value, [
      ...NEW_WEAPON_TYPE_FIELDS,
      ...(allowAvailability
        ? ['allowedJobIds', 'attackSpeed'].filter((field) => Object.hasOwn(value, field))
        : [])
    ])
  )
    throw new Error('Invalid new weapon type fields')
  const key = assertString(value.key, 'newWeaponTypes.key', 36, true)
  if (!UUID_PATTERN.test(key)) throw new Error('New weapon type key must be a UUID')
  if (value.category !== 'weapon' && value.category !== 'subWeapon')
    throw new Error('Invalid new weapon type category')

  const category = value.category
  const part = assertString(value.part, 'newWeaponTypes.part', 100, true)
  const englishName = assertString(value.englishName, 'newWeaponTypes.englishName', 100, true)
  const classGroupKeys = assertStringArray(value.classGroupKeys, 'newWeaponTypes.classGroupKeys', 2)
  if (classGroupKeys.some((classGroupKey) => !CLASS_GROUP_KEYS.has(classGroupKey)))
    throw new Error('Invalid new weapon type class group key')
  const allowedJobIds =
    value.allowedJobIds === undefined
      ? []
      : assertStringArray(value.allowedJobIds, 'newWeaponTypes.allowedJobIds', 100)
  if (
    allowedJobIds.some((key) => !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) ||
    (allowedJobIds.length && classGroupKeys.length)
  )
    throw new Error('직업군 또는 유효한 직업 key 하나 이상의 이용 범위를 지정하세요.')
  const attackSpeed = value.attackSpeed
  if (
    attackSpeed !== undefined &&
    attackSpeed !== null &&
    (category !== 'weapon' ||
      typeof attackSpeed !== 'number' ||
      !Number.isInteger(attackSpeed) ||
      attackSpeed < 1 ||
      attackSpeed > 8)
  )
    throw new Error('공격속도는 1~8 사이의 정수로 입력하세요.')
  const energySword =
    normalizedPart(part) === '에너지소드' ||
    normalizedPart(englishName).toLowerCase() === 'energysword'
  if (
    !allowedJobIds.length &&
    ((energySword &&
      (classGroupKeys.length !== 2 ||
        !classGroupKeys.includes('thief') ||
        !classGroupKeys.includes('pirate'))) ||
      (!energySword && classGroupKeys.length !== 1))
  )
    throw new Error('Invalid new weapon type class group selection')

  const handType =
    value.handType === null
      ? null
      : assertString(value.handType, 'newWeaponTypes.handType', 9, true)
  const weaponConstant =
    value.weaponConstant === null
      ? null
      : assertString(value.weaponConstant, 'newWeaponTypes.weaponConstant', 9, true)
  if (category === 'weapon') {
    if (handType !== 'oneHanded' && handType !== 'twoHanded')
      throw new Error('Primary weapon handType must be oneHanded or twoHanded')
    if (
      weaponConstant === null ||
      !/^\d+(?:\.\d{1,4})?$/.test(weaponConstant) ||
      Number(weaponConstant) <= 0 ||
      Number(weaponConstant) > 9999.9999
    )
      throw new Error('Invalid primary weapon constant')
  } else if (handType !== null || weaponConstant !== null) {
    throw new Error('Secondary weapon handType and weaponConstant must be null')
  }

  return {
    key,
    category,
    part,
    englishName,
    classGroupKeys,
    ...(allowedJobIds.length ? { allowedJobIds } : {}),
    ...(typeof attackSpeed === 'number' ? { attackSpeed } : {}),
    handType,
    weaponConstant
  }
}

export function weaponIdentity(category: string, part: string): string {
  return `${category}:${normalizedPart(part)}`
}

export type PendingWeaponType = NewWeaponType & { createdAt: string }

export function pendingWeaponId(key: string): string {
  return `pending:${key}`
}

export function pendingWeaponOption(weapon: PendingWeaponType): WeaponTypeOption {
  const { key, category, part, classGroupKeys, allowedJobIds, handType, weaponConstant } = weapon
  return {
    key: pendingWeaponId(key),
    category,
    part,
    classGroupKeys,
    ...(allowedJobIds ? { allowedJobIds } : {}),
    handType,
    weaponConstant
  }
}

export function validatePendingWeaponType(
  value: unknown,
  existing: readonly Pick<WeaponTypeOption, 'key' | 'category' | 'part'>[]
): NewWeaponType {
  const weapon = validateNewWeaponType(value, true)
  if (existing.some(({ key }) => key.toLowerCase() === weapon.key.toLowerCase()))
    throw new Error('이미 사용 중인 무기 키입니다.')
  const identity = weaponIdentity(weapon.category, weapon.part)
  if (existing.some(({ category, part }) => weaponIdentity(category, part) === identity))
    throw new Error('같은 분류에 이미 등록된 무기 이름입니다.')
  return weapon
}
