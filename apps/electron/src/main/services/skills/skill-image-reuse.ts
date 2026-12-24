import { cachedSource } from '../skill-groups'

type Row = Record<string, unknown>

/*
 * 이전 버전 스킬 이미지 재사용 판정(사용자 결정 2026-12-23).
 * 새 버전(마이너 포함)에 아직 뽑지 않은 스킬 이미지는, 스킬 원본이 이전 버전과 같으면 그 버전 이미지를 그대로 쓴다.
 * "같다" = ms_skill 행 · ms_skillH 행이 같다(이름·설명). ms_skillCommon 수치는 밸런스 조절이라 달라도 된다(사용자 2026-12-24).
 * 이미지 자체는 원본 표에 없어 비교할 수 없다.
 */
export function skillSignatures([skills, helps]: Row[][]): Map<string, string> {
  const parts = new Map<string, Row[][]>()
  const add = (rows: Row[], slot: number) => {
    for (const row of rows) {
      const id = String(row.skillID ?? '')
      if (!id) continue
      let entry = parts.get(id)
      if (!entry) parts.set(id, (entry = [[], []]))
      entry[slot].push(row)
    }
  }
  add(skills, 0)
  add(helps, 1)
  return new Map([...parts].map(([id, entry]) => [id, JSON.stringify(entry)]))
}

const signatureSource = cachedSource(['ms_skill', 'ms_skillH'], skillSignatures)

/** version과 from 사이에 원본이 같은 스킬 id만 돌려준다. 어느 쪽 원본을 못 읽으면 빈 집합(재사용 안 함). */
export async function unchangedSkills(
  root: string,
  resolve: Parameters<typeof signatureSource>[2],
  version: string,
  from: string,
  skillIds: string[]
): Promise<Set<string>> {
  try {
    const now = await signatureSource(root, version, resolve)
    const before = await signatureSource(root, from, resolve)
    return new Set(skillIds.filter((id) => now.has(id) && now.get(id) === before.get(id)))
  } catch {
    return new Set()
  }
}
