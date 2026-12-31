import {
  classifyEquipment,
  isMainEquipment,
  equipmentFamily,
  setFamilies,
  type JobName,
  type SetFamily,
  groups,
  type EquipmentRow,
  type Group
} from '../../../../../shared/equipment-browser'

export type Filters = {
  group: Group
  section: string
  main: boolean
  families: readonly SetFamily[]
  jobs: readonly JobName[]
  showHidden: boolean
  kind: string
  query: string
  /** 요구 레벨 정렬(같은 레벨은 ID 순) */
  levelOrder: 'asc' | 'desc'
}
export function indexRows(rows: EquipmentRow[], sets: Record<number, string>) {
  return rows.map((row) => {
    const classification = classifyEquipment(row)
    const setName = row.setItemId == null ? '' : sets[row.setItemId]
    const family = equipmentFamily(row, setName, classification)
    return {
      family,
      ...row,
      name: row.name || '이름 없음',
      ...classification,
      main: isMainEquipment(row, setName, classification, family)
    }
  })
}
export type Row = ReturnType<typeof indexRows>[number]
const order: Record<string, string[]> = {
  방어구: ['모자', '상의', '하의', '한벌옷', '신발', '장갑', '망토'],
  장신구: [
    '얼굴장식',
    '눈장식',
    '귀고리',
    '반지',
    '펜던트',
    '벨트',
    '어깨장식',
    '훈장',
    '엠블렘',
    '뱃지',
    '포켓 아이템',
    '아케인 심볼',
    '어센틱심볼',
    '그랜드 어센틱심볼',
    '프라임 어센틱심볼'
  ]
}

export function filterOptions(
  rows: Row[],
  group: Group,
  section: string,
  main: boolean,
  hidden: Set<number>,
  showHidden: boolean,
  families: readonly SetFamily[]
) {
  // 세트 계열 체크는 주력 보기의 모든 탭(캐시 제외)에 둔다.
  const showFamilies = main && group !== '캐시'
  const sections =
    group === '무기'
      ? ['한손무기', '두손무기', '보조무기']
      : group === '방어구'
        ? ['방어구', '장신구', '기타']
        : []
  const counts = new Map<string, number>()
  const types = new Map<string, number>()
  const matches: Row[] = []
  function increment(key: string) {
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const row of rows) {
    if (!showHidden && hidden.has(row.id)) continue
    const tab = row.group === '기타' || row.group === '장신구' ? '방어구' : row.group
    if (main && !row.main && tab !== '캐시') continue
    const excluded = main && row.family && !families.includes(row.family)
    if (!excluded) increment(tab)
    if (group !== tab) continue
    const sub = row.weapon ?? row.group
    if (!excluded) increment('sub:' + sub)
    if (sections.length && section !== sub) continue
    if (showFamilies && row.family) increment(row.family)
    if (excluded) continue
    types.set(row.kind, (types.get(row.kind) ?? 0) + 1)
    matches.push(row)
  }
  const priority = order[section] ?? []
  const rank = (key: string) => (priority.includes(key) ? priority.indexOf(key) : priority.length)
  const kinds = [...types].sort(([a, n], [b, m]) => rank(a) - rank(b) || m - n)
  const tabs = groups.map((id) => ({
    id,
    label: id + ' (' + (counts.get(id) ?? 0).toLocaleString() + ')'
  }))

  const options = sections.map((key) => ({
    key,
    label: key + ' (' + (counts.get('sub:' + key) ?? 0).toLocaleString() + ')'
  }))
  kinds.unshift(['전체', matches.length])
  const familyOptions = showFamilies
    ? setFamilies
        .map(([name]) => ({ name, count: counts.get(name) ?? 0 }))
        .filter(({ name, count }) => count > 0 || !families.includes(name))
    : []
  return { matches, tabs, kinds, options, familyOptions }
}
export function searchRows(
  rows: Row[],
  kind: string,
  query: string,
  levelOrder: 'asc' | 'desc' = 'asc'
) {
  const text = query.trim().toLowerCase()
  const sign = levelOrder === 'asc' ? 1 : -1
  return rows
    .filter(
      (row) =>
        (kind === '전체' || kind === row.kind) &&
        (!text || row.name.toLowerCase().includes(text) || String(row.id).includes(text))
    )
    .sort((a, b) => sign * (a.reqLevel - b.reqLevel) || a.id - b.id)
}

export function rangeIds(rows: { id: number }[], a: number, b: number) {
  return new Set(rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((row) => row.id))
}
/** 기존 선택(base)에 a~b 범위를 더하거나(add) 뺀다. 클릭 · 끌기가 이전 선택을 지우지 않게 한다. */
export function applyRange(
  base: ReadonlySet<number>,
  rows: { id: number }[],
  a: number,
  b: number,
  add: boolean
) {
  const next = new Set(base)
  for (const id of rangeIds(rows, a, b)) {
    if (add) next.add(id)
    else next.delete(id)
  }
  return next
}
export function addRecent(list: string[], query: string) {
  const term = query.trim()
  return term ? [term, ...list.filter((x) => x !== term)].slice(0, 20) : list
}
export function restore(key: 'hidden' | 'recent'): unknown[] {
  try {
    const value = JSON.parse(localStorage.getItem('equipment-browser:' + key) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}
export function save(key: 'hidden' | 'recent', values: number[] | string[]) {
  try {
    localStorage.setItem('equipment-browser:' + key, JSON.stringify(values))
  } catch {
    /* 저장소 사용 불가 시 세션에서만 유지 */
  }
}
