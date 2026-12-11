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

const CLASS_GROUP_KEYS = new Set(['warrior', 'mage', 'archer', 'thief', 'pirate'])

function normalizedPart(part: string): string {
  return part.replace(/\s+/gu, '')
}

export function validateNewWeaponType(value: unknown): NewWeaponType {
  if (!isObject(value) || !hasExactFields(value, NEW_WEAPON_TYPE_FIELDS))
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
  const energySword =
    normalizedPart(part) === '에너지소드' ||
    normalizedPart(englishName).toLowerCase() === 'energysword'
  if (
    (energySword &&
      (classGroupKeys.length !== 2 ||
        !classGroupKeys.includes('thief') ||
        !classGroupKeys.includes('pirate'))) ||
    (!energySword && classGroupKeys.length !== 1)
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
  const { key, category, part, classGroupKeys, handType, weaponConstant } = weapon
  return { key: pendingWeaponId(key), category, part, classGroupKeys, handType, weaponConstant }
}

export function validatePendingWeaponType(
  value: unknown,
  existing: readonly Pick<WeaponTypeOption, 'key' | 'category' | 'part'>[]
): NewWeaponType {
  const weapon = validateNewWeaponType(value)
  if (existing.some(({ key }) => key.toLowerCase() === weapon.key.toLowerCase()))
    throw new Error('이미 사용 중인 무기 키입니다.')
  const identity = weaponIdentity(weapon.category, weapon.part)
  if (existing.some(({ category, part }) => weaponIdentity(category, part) === identity))
    throw new Error('같은 분류에 이미 등록된 무기 이름입니다.')
  return weapon
}
