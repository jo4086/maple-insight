import type { CoreAssignRequest, CoreTier } from '../../shared/skill-cores'
import {
  type GroupAction,
  type SkillDetailRequest,
  type GroupResult,
  type SkillGroupMember,
  type GroupListOptions,
  type MemberInfo
} from '../../shared/skill-groups'
import { listSkillBondsWithDb } from '../services/skill-bonds'
import { classifyCores, coreCandidates, coreJobs, coreSource } from '../services/skill-cores'
import { candidates, detailSource, skillSource } from '../services/skill-groups'

import type { MainIpcContext } from './register'
import { registerSkillStatHandlers } from './skill-stats'

type DB = Pick<
  typeof import('@maple/db/admin/skill-group'),
  'listSkillGroups' | 'listHiddenSkills' | 'applySkillGroupChanges'
>
export function groupError(error: unknown) {
  if (error instanceof Error) {
    if (error.name === 'SkillGroupConflictError')
      return '다른 곳에서 바뀌었습니다. 새로고침 후 다시 시도하세요.'
    if (error.name === 'SkillGroupValidationError') return '입력을 확인하세요. ' + error.message
  }
  return '스킬 묶음 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.'
}

export async function applyGroups(
  db: DB,
  { changes, hideCreated, restore }: GroupAction
): Promise<GroupResult> {
  // 새 묶음의 숨김·메모(되돌리기로 다시 만드는 묶음 포함)를 생성과 같은 transaction에 넣는다.
  const create = changes.create?.map((group) => {
    const ids = new Set(group.members.map((m) => m.skillId))
    const previous = restore?.find((g) => g.members.some((m) => ids.has(m.skillId)))
    const hidden = hideCreated || previous?.hidden
    return {
      ...group,
      ...(hidden && { hidden: true, hiddenReason: previous?.hiddenReason ?? null }),
      ...(previous?.note && { note: previous.note })
    }
  })
  return db.applySkillGroupChanges(create ? { ...changes, create } : changes)
}

/** 정식 등록 직업의 1~3차(1.5·2.5차 포함) jobID. */
export async function lowStageJobIds(): Promise<Set<string>> {
  const { listJobClasses } = await import('@maple/db/admin')
  const ids = new Set<string>()
  for (const job of await listJobClasses())
    for (const a of job.advancements) {
      const stage = Number(a.stage)
      if (stage >= 1 && stage <= 3) ids.add(a.jobId)
    }
  return ids
}

export function registerSkillGroupHandlers(
  context: MainIpcContext,
  connect: () => Promise<DB> = () => import('@maple/db/admin/skill-group'),
  source = skillSource(),
  lowStages: () => Promise<Set<string>> = lowStageJobIds,
  linkSkills = async () => (await import('@maple/db/admin/link-skill')).listLinkSkills(),
  memos: () => Promise<
    Pick<typeof import('@maple/db/admin/skill-memo'), 'listSkillMemos' | 'saveSkillMemo'>
  > = () => import('@maple/db/admin/skill-memo'),
  cores = coreSource(),
  jobClasses = async () => (await import('@maple/db/admin')).listJobClasses(),
  bondDb: () => Promise<
    Pick<
      typeof import('@maple/db/admin/skill-bond'),
      'assignJobFifthSkillCore' | 'unassignJobFifthSkillCore'
    >
  > = () => import('@maple/db/admin/skill-bond')
) {
  const list = 'skill-groups:list',
    apply = 'skill-groups:apply'
  const details = detailSource()
  // 정보 보기 원본(ms_skillLevel 등 약 45MB)은 첫 클릭 때 읽으면 몇 초 걸린다.
  // 목록 응답을 보낸 뒤 백그라운드로 미리 읽어 둔다(실패는 무시: 클릭 때 다시 읽고 오류를 보인다).
  function warm(version: string) {
    setTimeout(() => {
      details(context.resolveManagedDataRoot(), version, context.resolveVisibleVersion).catch(
        () => undefined
      )
    }, 0)
  }
  async function load(version: string) {
    try {
      return await source(context.resolveManagedDataRoot(), version, context.resolveVisibleVersion)
    } catch {
      throw new Error('선택한 버전의 스킬·공식·직업 원본을 읽을 수 없습니다.')
    }
  }
  context.ipcMain.handle(list, async (_, version?: string, options?: GroupListOptions) => {
    let groups, hidden
    let exclude = new Set<string>()
    try {
      const db = await connect()
      ;[groups, hidden, exclude] = await Promise.all([
        db.listSkillGroups(),
        db.listHiddenSkills(),
        version !== undefined && options?.excludeLowStages === true ? lowStages() : exclude
      ])
    } catch (error) {
      throw new Error(groupError(error))
    }
    const wantCandidates = options?.candidates !== false
    if (version !== undefined) warm(version)
    // 묶음 보기는 원본을 못 읽어도 열리게 한다(직업명·invisible만 빠진다).
    // 후보도 구성 정보도 필요 없으면(스킬 목록) 원본을 읽지 않는다.
    const index =
      version === undefined || (!wantCandidates && !options?.members)
        ? undefined
        : wantCandidates
          ? await load(version)
          : await load(version).catch(() => undefined)
    const memberInfo: Record<string, MemberInfo> = {}
    if (index)
      for (const g of groups)
        for (const { skillId } of g.members) {
          const row = index.get(skillId)
          if (row) memberInfo[skillId] = { jobName: row.jobName, invisible: row.invisible }
        }
    return {
      groups,
      hidden,
      candidates: index && wantCandidates ? candidates(index, groups, exclude) : [],
      excludedJobCount: exclude.size,
      ...(index && { memberInfo })
    }
  })
  context.ipcMain.handle(apply, async (_, version: string, action: GroupAction) => {
    if (!action?.changes || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version))
      throw new Error('잘못된 스킬 변경 요청입니다.')
    const { changes } = action
    if (
      changes.create?.length ||
      changes.update?.some((p) => p.addMembers?.length) ||
      changes.hideSkills?.length
    ) {
      const index = await load(version)
      function resolve(member: SkillGroupMember) {
        const row = index.get(member.skillId)
        if (!row) throw new Error('현재 버전에 없는 skillID입니다. ' + member.skillId)
        member.jobId = row.jobId
        member.skillName = row.skillName
      }
      changes.create?.forEach((g) => g.members.forEach(resolve))
      changes.update?.forEach((p) => p.addMembers?.forEach(resolve))
      changes.hideSkills?.forEach(resolve)
    }
    try {
      return await applyGroups(await connect(), action)
    } catch (error) {
      throw new Error(groupError(error))
    }
  })
  const detail = 'skill-groups:detail'
  context.ipcMain.handle(detail, async (_, request: SkillDetailRequest) => {
    if (typeof request?.skillId !== 'string' || !/^[0-9]+$/.test(request.skillId))
      throw new Error('잘못된 skillID입니다.')
    let index
    try {
      index = await details(
        context.resolveManagedDataRoot(),
        request.version,
        context.resolveVisibleVersion
      )
    } catch {
      throw new Error('선택한 버전의 스킬 상세 원본을 읽을 수 없습니다.')
    }
    const row = index.get(request.skillId)
    if (!row) throw new Error('현재 버전에 없는 skillID입니다.')
    return row
  })
  // 링크 스킬: 보유 직업 본인용(owner)과 넘겨받은 직업용(receiver) skillID 관계
  const links = 'skill-groups:links'
  context.ipcMain.handle(links, async () => {
    try {
      return await linkSkills()
    } catch {
      throw new Error('링크 스킬 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.')
    }
  })
  // 스킬 결합: DB(사람이 정한 것) + 생성 JSON(원본에서 다시 계산되는 것). DB를 못 읽으면 JSON만.
  context.ipcMain.handle('skill-bonds:list', (_, version: unknown) =>
    listSkillBondsWithDb(
      typeof version === 'string' && /^\d+(\.\d+)+$/.test(version) ? version : ''
    )
  )
  // skillID별 사용자 메모
  const memoList = 'skill-groups:memos',
    memoSave = 'skill-groups:save-memo'
  context.ipcMain.handle(memoList, async () => {
    try {
      return await (await memos()).listSkillMemos()
    } catch {
      throw new Error('스킬 메모 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.')
    }
  })
  context.ipcMain.handle(memoSave, async (_, skillId: unknown, memo: unknown) => {
    try {
      return await (await memos()).saveSkillMemo(skillId, memo)
    } catch (error) {
      if (error instanceof Error && error.name === 'SkillMemoValidationError')
        throw new Error('메모를 저장하지 못했습니다. ' + error.message)
      throw new Error('스킬 메모 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.')
    }
  })
  // 5차·6차 코어 분류(버전 원본 + 직업 DB). 직업 DB를 못 읽으면 직업 이름·6차 jobID 없이 분류한다.
  const coreList = 'skill-cores:list'
  context.ipcMain.handle(coreList, async (_, version: unknown, tier: unknown) => {
    if (typeof version !== 'string' || (tier !== 'fifth' && tier !== 'sixth'))
      throw new Error('잘못된 코어 목록 요청입니다.')
    let source
    try {
      source = await cores(context.resolveManagedDataRoot(), version, context.resolveVisibleVersion)
    } catch {
      throw new Error('선택한 버전의 스킬 원본(ms_skill, ms_skillH)을 읽을 수 없습니다.')
    }
    const jobs = await jobClasses().then(coreJobs, () => coreJobs([]))
    warm(version)
    return {
      sections: classifyCores(source.skills, source.helps, jobs, tier as CoreTier),
      jobsLoaded: jobs.sixth.length > 0
    }
  })
  // 코어 점검 > 미배정 후보와 직업 배정(DB job_fifth_skill_cores)
  const coreCandidateList = 'skill-cores:candidates',
    coreAssign = 'skill-cores:assign',
    coreUnassign = 'skill-cores:unassign'
  context.ipcMain.handle(coreCandidateList, async (_, version: unknown) => {
    if (typeof version !== 'string' || !/^\d+(\.\d+)+$/.test(version))
      throw new Error('잘못된 후보 요청입니다.')
    let source
    try {
      source = await cores(context.resolveManagedDataRoot(), version, context.resolveVisibleVersion)
    } catch {
      throw new Error('선택한 버전의 스킬 원본(ms_skill, ms_skillH)을 읽을 수 없습니다.')
    }
    const bonds = await listSkillBondsWithDb(version)
    const used = new Set(
      Object.values(bonds.jobCores).flatMap((c) => [...c.fifthSkill, ...c.fifthCommon])
    )
    return {
      candidates: coreCandidates(
        source.skills,
        used,
        new Set([...(bonds.dummies ?? []), ...(bonds.retired ?? [])])
      ),
      origin: bonds.origin ?? 'json'
    }
  })
  const assignInput = (value: unknown): CoreAssignRequest => {
    const v = (value ?? {}) as Partial<CoreAssignRequest>
    if (
      typeof v.jobClassKey !== 'string' ||
      !v.jobClassKey.trim() ||
      typeof v.skillId !== 'string' ||
      !/^\d+$/.test(v.skillId) ||
      typeof v.skillName !== 'string'
    )
      throw new Error('잘못된 배정 요청입니다.')
    return { jobClassKey: v.jobClassKey, skillId: v.skillId, skillName: v.skillName }
  }
  context.ipcMain.handle(coreAssign, async (_, value: unknown) => {
    const input = assignInput(value)
    try {
      return await (await bondDb()).assignJobFifthSkillCore(input)
    } catch {
      throw new Error('스킬 결합 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.')
    }
  })
  context.ipcMain.handle(coreUnassign, async (_, value: unknown) => {
    const input = assignInput(value)
    try {
      return await (await bondDb()).unassignJobFifthSkillCore(input)
    } catch {
      throw new Error('스킬 결합 DB에 접근하지 못했습니다. 연결과 테이블을 확인하세요.')
    }
  })
  return [
    list,
    apply,
    detail,
    ...registerSkillStatHandlers(context, details),
    links,
    memoList,
    memoSave,
    coreList,
    coreCandidateList,
    coreAssign,
    coreUnassign
  ]
}
