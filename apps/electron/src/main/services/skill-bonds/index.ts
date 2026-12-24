import type { SixthPart, SkillBond, SkillBondData } from '../../../shared/skill-bonds'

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
    dummies: data.dummies ?? [],
    retired: data.retired ?? [],
    links: data.links ?? []
  } as SkillBondData
}

/** DB(@maple/db/admin/skill-bond listSkillBonds)가 돌려주는 모양 중 여기서 쓰는 부분 */
export type DbBondRows = {
  bonds: {
    key: string
    jobClassKey: string
    tier: SkillBond['tier']
    kind: 'enhance' | 'fifth_skill' | 'mastery' | 'sixth_skill'
    status: SkillBond['status']
    title: string | null
    iconSkillIds: string[]
    members: { skillId: string; skillName: string; jobId: string; position: number }[]
  }[]
  parts: {
    jobClassKey: string
    parentSkillId: string
    skillId: string
    skillName: string
    position: number
  }[]
  fifthCores: { jobClassKey: string; skillId: string; skillName: string; position: number }[]
}

const PREFIX: Record<DbBondRows['bonds'][number]['kind'], string> = {
  enhance: '',
  fifth_skill: '스킬 코어 · ',
  mastery: '마스터리 · ',
  sixth_skill: '스킬 코어 · '
}

/**
 * 사람이 정한 것은 DB(결합 · 문서 부속 · 직업별 5차 스킬 코어 배정), 원본에서 다시 계산되는 것은 생성 JSON
 * (더미 · 추론 부속 · 5차 강화 코어 목록 · 5차 공용 · 6차 강화)에서 가져와 합친다(REQ004 개정안).
 * 5차 스킬 코어는 JSON(사본 skillID 포함)에 DB 배정(화면에서 추가한 것)을 더한다.
 */
export function mergeDbBonds(json: SkillBondData, db: DbBondRows): SkillBondData {
  const jobName = new Map<string, string>()
  for (const x of [...json.bonds, ...json.sixthParts, ...json.fifthCores])
    if ('jobName' in x && x.jobName) jobName.set(x.job, x.jobName)
  const partName = new Map(json.sixthParts.map((p) => [p.parent, p.parentName]))
  const memberName = new Map(
    json.bonds.flatMap((b) => b.members.map((m) => [m.skillId, m.skillName] as const))
  )
  const bonds: SkillBond[] = db.bonds.map((b) => ({
    key: b.key,
    tier: b.tier,
    job: b.jobClassKey,
    jobName: jobName.get(b.jobClassKey) ?? b.jobClassKey,
    status: b.status,
    core: PREFIX[b.kind] + (b.title ?? b.members.map((m) => m.skillName).join(' / ')),
    ...(b.iconSkillIds.length ? { icons: b.iconSkillIds } : {}),
    members: b.members.map(({ skillId, skillName, jobId }) => ({ skillId, skillName, jobId }))
  }))
  const docParts = new Map<string, SixthPart>()
  for (const p of db.parts) {
    const id = p.jobClassKey + '|' + p.parentSkillId
    const entry = docParts.get(id) ?? {
      job: p.jobClassKey,
      jobName: jobName.get(p.jobClassKey) ?? p.jobClassKey,
      parent: p.parentSkillId,
      parentName: partName.get(p.parentSkillId) ?? memberName.get(p.parentSkillId) ?? '',
      source: 'doc' as const,
      members: []
    }
    entry.members.push({ skillId: p.skillId, skillName: p.skillName, show: true })
    docParts.set(id, entry)
  }
  const jobCores: SkillBondData['jobCores'] = {}
  for (const [job, lists] of Object.entries(json.jobCores)) jobCores[job] = { ...lists }
  for (const c of [...db.fifthCores].sort((a, b) => a.position - b.position)) {
    const lists = (jobCores[c.jobClassKey] ??= {
      fifthSkill: [],
      fifthCommon: [],
      sixthEnhance: []
    })
    if (!lists.fifthSkill.includes(c.skillId)) lists.fifthSkill = [...lists.fifthSkill, c.skillId]
  }
  return {
    ...json,
    bonds,
    jobCores,
    sixthParts: [...json.sixthParts.filter((p) => p.source !== 'doc'), ...docParts.values()],
    origin: 'db'
  }
}

/** DB가 있으면 합치고, 연결 · 테이블이 없으면 생성 JSON만 쓴다(origin: json). */
export async function listSkillBondsWithDb(
  version: string,
  load: (version: string) => Promise<DbBondRows> = async (v) =>
    (await import('@maple/db/admin/skill-bond')).listSkillBonds({
      version: v
    }) as Promise<DbBondRows>
): Promise<SkillBondData> {
  const json = listSkillBonds(version)
  if (!version) return json
  try {
    return mergeDbBonds(json, await load(version))
  } catch {
    return { ...json, origin: 'json' }
  }
}
