import type { JobGroup } from '../../../../shared/job-data'
import type { LinkSkill } from '../../../../shared/skill-groups'

/**
 * 스킬 목록의 0차 규칙(사용자 결정 2026-12-19).
 * 0차 jobID는 여러 직업이 같이 쓰므로(모험가 000, 노블레스 1000 등) 0차 스킬은 그 직업의 것만 보인다.
 * - 자기 링크 스킬(owner)만 보인다. 이름 뒤 직업 괄호는 떼고 링크 이름으로 보인다.
 * - 시그너스 엘리멘탈 하모니는 직업 주스탯에 맞는 것 하나만 보인다.
 * - 모든 직업이 늘 가진 초보자 스킬(ZERO_ALWAYS)은 보인다(2026-12-22). 연합의 의지는 배워야 생겨 숨긴다.
 * - 자기 링크 스킬·늘 가진 스킬은 invisible이어도 고정으로 보인다(인빈서블 빌리프 = 전사 모험가 링크).
 * - 모든 직업이 같은 툴팁으로 가진 스킬(ZERO_SHARED)은 보이되 공용 스킬 페이지로 가는 링크로 보인다.
 * - 나머지 0차 스킬은 숨김으로 센다(숨김 항목 보기로 볼 수 있다).
 */
export type ZeroStageRule = {
  /** 이 직업의 0차 jobID */
  jobIds: Set<string>
  /** 0차에서 보일 skillID */
  visible: Set<string>
  /** 표시 이름(링크 변형의 직업 괄호 뗀 이름) */
  names: Map<string, string>
  /** 이 직업만 0차에 가진 스킬 이름(ZERO_OWN) */
  own: Set<string>
}

/** 엘리멘탈 하모니(jobID 1000) 4종이 올리는 스탯. ms_skillCommon의 lv2str·lv2dex·lv2int·lv2luk로 확인(1.2.421). */
export const ELEMENTAL_HARMONY: Record<string, string> = {
  '10000246': 'STR',
  '10000247': 'DEX',
  '10000248': 'INT',
  '10000249': 'LUK'
}

/** 인게임에서 늘 가진 0차 스킬(사용자 확인: 히어로 스킬창, 2026-12-22) */
export const ZERO_ALWAYS = new Set([
  '리턴 투 메이플',
  '영웅의 메아리',
  '달팽이 세마리',
  '회복',
  '민첩한 몸놀림'
])

/**
 * 0차 jobID에 자기 스킬이 있는 직업(사용자 확인 2026-12-23). 링크 스킬은 링크 규칙으로 따로 보인다.
 * 제로: jobID 10000. 초월자 스킬은 하이퍼 자리(skill-stage.ts TRANSCENDENT_SKILLS)라 여기 없다.
 */
export const ZERO_OWN: Record<string, readonly string[]> = {
  zero: [
    '리트레이스 템플',
    '듀얼 컴뱃',
    '디바인 포스',
    '버스트 점프',
    '버스트 스텝',
    '버스트 스텝 리미터',
    '륀느의 가호',
    '리졸브 타임',
    '초월자의 의지'
  ]
}

/** 모든 직업 공용 스킬 이름 → 공용 스킬 페이지의 대표 skillID */
export const ZERO_SHARED: Record<string, string> = {
  '정령의 축복': '0000012',
  '여제의 축복': '0000073'
}

/**
 * 5차 모든 직업 공용(jobID 40000, 사용자 결정 2026-12-24). 스킬 목록 5차 공용 코어에서는 공용 스킬 > 5차 공용으로 가는 링크로 보인다.
 * 에르다 샤워 · 스파이더 인 미러 · 크레스트 오브 더 솔라는 직업마다 계수가 달라 링크로 두지 않는다(직업 행 그대로).
 * 에르다 퍼미에이션은 1.2.419부터 있다.
 */
export const FIFTH_SHARED = new Set([
  '에르다 노바',
  '에르다의 의지',
  '블링크',
  '로프 커넥트',
  '쓸만한 홀리 심볼',
  '쓸만한 홀리 파운틴',
  '쓸만한 윈드 부스터',
  '쓸만한 어드밴스드 블레스',
  '쓸만한 컴뱃 오더스',
  '쓸만한 하이퍼 바디',
  '쓸만한 샤프 아이즈',
  '쓸만한 미스틱 도어',
  '에르다 퍼미에이션'
])
/**
 * 공용 스킬 > 5차 공용 탭에만 함께 보이는 스킬(사용자 요청 2026-12-29).
 * 공격 계수는 직업마다 달라 스킬 목록에서는 링크로 바꾸지 않고 직업 행 그대로 둔다.
 * 패시브 효과(공격력 · 마력 = 레벨)는 모든 직업이 같다.
 */
export const FIFTH_SHARED_TAB_ONLY = ['스파이더 인 미러', '크레스트 오브 더 솔라']
export const FIFTH_SHARED_JOB_ID = '40000'

/** 공용 스킬 페이지로 가는 경로(전체 공용 · 5차 공용). 공용이 아니면 undefined */
export function sharedSkillPath(skill: {
  skillId: string
  skillName: string
  jobId: string
}): string | undefined {
  const name = skill.skillName.trim()
  if (ZERO_SHARED[name]) return '/skill/common?skillId=' + ZERO_SHARED[name]
  if (skill.jobId === FIFTH_SHARED_JOB_ID && FIFTH_SHARED.has(name))
    return '/skill/common?tab=fifth&skillId=' + skill.skillId
  return undefined
}

/** 링크 변형 이름과 직업 이름이 다른 경우 */
const VARIANT_ALIAS: Record<string, string> = {
  듀얼블레이드: '듀얼블레이더',
  캐논슈터: '캐논마스터'
}

const norm = (text: string) => text.replace(/[\s,()]/g, '')

function jobNames(group: JobGroup): string[] {
  return [group.representativeName, group.databaseMetadata?.displayName ?? '']
    .filter(Boolean)
    .map(norm)
}

function classGroups(group: JobGroup): string[] {
  return group.source === 'taxonomy' ? (group.databaseMetadata?.classGroup ?? []) : group.classGroup
}

function mainStats(group: JobGroup): string[] {
  return (group.databaseMetadata?.mainStat ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function zeroStageRule(group: JobGroup, links: LinkSkill[]): ZeroStageRule {
  const jobIds = new Set(
    group.advancements.filter(({ stage }) => Number(stage) === 0).map(({ jobId }) => jobId)
  )
  const names = jobNames(group)
  const classes = classGroups(group)
  const visible = new Set<string>()
  const labels = new Map<string, string>()
  const owners = links.flatMap((link) =>
    link.members.filter((m) => m.role === 'owner').map((member) => ({ link, member }))
  )
  for (const { link, member } of owners) {
    if (member.variant) labels.set(member.skillId, link.name)
    if (!jobIds.has(member.jobId)) continue
    const mine = member.variant
      ? names.includes(norm(member.variant)) ||
        names.includes(VARIANT_ALIAS[norm(member.variant)] ?? '') ||
        classes.includes(member.variant)
      : // 0차 jobID 하나에 링크가 여럿이면(데몬 3001) 링크의 직업 이름으로 고른다.
        owners.filter((o) => o.member.jobId === member.jobId && !o.member.variant).length === 1 ||
        names.includes(norm(link.job))
    if (mine) visible.add(member.skillId)
  }
  const stats = mainStats(group)
  if (jobIds.has('1000'))
    for (const [skillId, stat] of Object.entries(ELEMENTAL_HARMONY))
      if (stats.includes(stat)) visible.add(skillId)
  return { jobIds, visible, names: labels, own: new Set(ZERO_OWN[group.classKey ?? ''] ?? []) }
}

/** 0차 규칙을 반영한 숨김 집합: 0차 스킬은 규칙이 보이게 한 것만 보이고 나머지는 숨긴다. */
export function zeroStageHidden(
  hidden: Set<string>,
  skills: { skillId: string; jobId: string; skillName?: string }[],
  rule: ZeroStageRule | null
): Set<string> {
  if (!rule) return hidden
  const next = new Set(hidden)
  for (const { skillId, jobId, skillName = '' } of skills) {
    if (!rule.jobIds.has(jobId)) continue
    const name = skillName.trim()
    if (
      rule.visible.has(skillId) ||
      ZERO_ALWAYS.has(name) ||
      rule.own.has(name) ||
      name in ZERO_SHARED
    )
      next.delete(skillId)
    else next.add(skillId)
  }
  return next
}
