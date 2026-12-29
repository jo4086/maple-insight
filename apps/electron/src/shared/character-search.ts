export const docsUrl = 'https://openapi.nexon.com/ko/game/maplestory/'
const root = 'https://open.api.nexon.com/maplestory/v1/'
export const endpoints = [
  ...[
    'basic',
    'popularity',
    'stat',
    'hyper-stat',
    'propensity',
    'ability',
    'item-equipment',
    'cashitem-equipment',
    'symbol-equipment',
    'set-effect',
    'beauty-equipment',
    'android-equipment',
    'pet-equipment',
    'link-skill',
    'vmatrix',
    'hexamatrix',
    'hexamatrix-stat',
    'dojang',
    'other-stat',
    // 2026-03-19부터 ring-exchange-skill-equipment 대신 이 경로(사용자 안내 2026-12-29)
    'ring-reserve-skill-equipment'
  ].map((name) => 'character/' + name),
  ...['0', '1', '1.5', '2', '2.5', '3', '4', 'hyperpassive', 'hyperactive', '5', '6'].map(
    (grade) => 'character/skill?character_skill_grade=' + grade
  ),
  'user/union',
  'user/union-raider',
  'user/union-artifact',
  'user/union-champion'
]
export const validName = (value: unknown): value is string =>
  typeof value === 'string' && /^[가-힣A-Za-z0-9]{1,12}$/.test(value)
export const validFile = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{8}-\d{6}_[가-힣A-Za-z0-9]{1,12}\.json$/.test(value)
export function characterUrl(endpoint: string, value: string): string {
  if (endpoint !== 'id' && !endpoints.includes(endpoint)) throw new Error('잘못된 요청입니다.')
  const url = new URL(endpoint, root)
  url.searchParams.set(endpoint === 'id' ? 'character_name' : 'ocid', value)
  return url.href
}
export function fileName(name: string, date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return (
    local.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '_' + name + '.json'
  )
}
export type Entry =
  { status: number; data: unknown } | { status: number; error: { name: string; message: string } }
export type Snapshot = {
  characterName: string
  ocid: string
  fetchedAt: string
  responses: Record<string, Entry>
}
export function summarize({ characterName, fetchedAt, responses }: Snapshot) {
  const basic = responses['character/basic']
  const data = (basic && 'data' in basic ? basic.data : null) as Record<string, unknown> | null
  const items = Object.values(responses)
  const failed = items.filter((item) => 'error' in item).length
  return {
    characterName,
    fetchedAt,
    failed,
    success: items.length - failed,
    world: typeof data?.world_name === 'string' ? data.world_name : '',
    job: typeof data?.character_class === 'string' ? data.character_class : '',
    level: typeof data?.character_level === 'number' ? data.character_level : null
  }
}
export type HistoryItem = ReturnType<typeof summarize> & { file: string }
export type SearchResult = { snapshot: Snapshot } | { message: string }
export interface CharacterApi {
  search(name: string): Promise<SearchResult>
  history(): Promise<HistoryItem[]>
  read(file: string): Promise<Snapshot>
  /** 저장된 조회 결과를 휴지통으로 보낸다(복원 가능). */
  remove(file: string): Promise<void>
  open(url: string): Promise<void>
  onProgress(listener: (progress: string) => void): () => void
}
