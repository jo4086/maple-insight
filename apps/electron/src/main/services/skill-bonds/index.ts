import type { SkillBondData } from '../../../shared/skill-bonds'

/**
 * 임시: DB 테이블(packages/database/db/docs/REQUESTS/REQ004/skill-bonds.md) 승인 전까지
 * 추론 스크립트(data-admin/src/infer-skill-bonds.ts: 사용자 문서 + 버전별 원본) 결과 JSON을 돌려준다.
 * 결합은 버전마다 다를 수 있어(메카닉 1.2.422 리마스터) versions/<버전>.json으로 나눈다.
 * 고른 버전 파일이 없으면 그보다 앞선 가장 가까운 버전, 그것도 없으면 가장 이른 버전을 쓴다.
 * 테이블이 생기면 DB를 읽게 바꾸고 JSON은 지운다.
 */
type BondFile = SkillBondData & { source?: string; problems?: string[]; uncertain?: string[] }

const files = import.meta.glob<BondFile>('./versions/*.json', { eager: true, import: 'default' })

const order = (v: string) => v.split('.').map(Number)
export function compareVersion(a: string, b: string): number {
  const [x, y] = [order(a), order(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i += 1)
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

/** 결합 파일 버전 중 version에 쓸 것 */
export function pickBondVersion(available: string[], version: string): string | undefined {
  const sorted = [...available].sort(compareVersion)
  return sorted.filter((v) => compareVersion(v, version) <= 0).pop() ?? sorted[0]
}

const byVersion = new Map(
  Object.entries(files).map(([path, data]) => [path.replace(/^.*\/|\.json$/g, ''), data])
)

export function listSkillBonds(version: string): SkillBondData {
  const picked = pickBondVersion([...byVersion.keys()], version)
  const data = picked ? byVersion.get(picked) : undefined
  if (!data) return { bonds: [], fifthCores: [], jobCores: {}, sixthParts: [] }
  return {
    bonds: data.bonds,
    fifthCores: data.fifthCores,
    jobCores: data.jobCores,
    sixthParts: data.sixthParts,
    dummies: data.dummies ?? []
  } as SkillBondData
}
