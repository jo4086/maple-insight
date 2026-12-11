import { affiliationKeyMap } from '@maple/data-core'

import type { JobCatalog } from './job-catalog'
import { builtInRaces } from './job-races'

export type TaxonomyField = 'affiliation' | 'race'
export type TaxonomyOption = { key: string; label: string }
export type CustomTaxonomyOption = TaxonomyOption & { createdAt: string }

export const builtInAffiliations = Object.entries(affiliationKeyMap).map(([label, key]) => ({
  key,
  label
}))

export function taxonomyOptions(
  field: TaxonomyField,
  catalog?: JobCatalog | null,
  databaseOptions?: readonly TaxonomyOption[]
): TaxonomyOption[] {
  return field === 'race'
    ? [...(databaseOptions ?? builtInRaces), ...(catalog?.customRaces ?? [])]
    : [...(databaseOptions ?? builtInAffiliations), ...(catalog?.customAffiliations ?? [])]
}

export function isTaxonomyKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z]+(-[a-z]+)*$/.test(value) && value === value.trim()
}

export const isStoredTaxonomyKey = (value: unknown): value is string =>
  isTaxonomyKey(value) ||
  (typeof value === 'string' && value === value.trim() && /^[a-z0-9-]{1,40}$/.test(value))

export function validateTaxonomyOption(
  value: unknown,
  existing: readonly TaxonomyOption[],
  validKey = isTaxonomyKey
): string[] {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== 2 ||
    !Object.hasOwn(value, 'key') ||
    !Object.hasOwn(value, 'label')
  )
    return ['입력 형식이 올바르지 않습니다.']

  const { key, label } = value as Partial<TaxonomyOption>
  const errors: string[] = []
  if (!validKey(key))
    errors.push('key는 영문 소문자로 입력하고 단어 사이는 하이픈 하나로 연결하세요.')
  else if (existing.some((option) => option.key === key)) errors.push('이미 사용 중인 key입니다.')
  const trimmedLabel = typeof label === 'string' ? label.trim() : ''
  const characters = [...trimmedLabel]
  if (!characters.length || characters.length > 20) errors.push('표시명은 1~20자로 입력하세요.')
  else if (
    characters.some((character) => {
      const code = character.charCodeAt(0)
      return code <= 31 || code === 127
    })
  )
    errors.push('표시명에는 제어 문자를 사용할 수 없습니다.')
  else if (existing.some((option) => option.label === trimmedLabel))
    errors.push('이미 사용 중인 표시명입니다.')
  return errors
}
