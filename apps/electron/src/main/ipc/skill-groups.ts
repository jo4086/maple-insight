import {
  type GroupAction,
  type SkillDetailRequest,
  type GroupResult,
  type SkillGroupMember
} from '../../shared/skill-groups'
import { candidates, detailSource, skillSource } from '../services/skill-groups'

import type { MainIpcContext } from './register'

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

export function registerSkillGroupHandlers(
  context: MainIpcContext,
  connect: () => Promise<DB> = () => import('@maple/db/admin/skill-group'),
  source = skillSource()
) {
  const list = 'skill-groups:list',
    apply = 'skill-groups:apply'
  async function load(version: string) {
    try {
      return await source(context.resolveManagedDataRoot(), version, context.resolveVisibleVersion)
    } catch {
      throw new Error('선택한 버전의 스킬·공식·직업 원본을 읽을 수 없습니다.')
    }
  }
  context.ipcMain.handle(list, async (_, version?: string) => {
    let groups, hidden
    try {
      const db = await connect()
      ;[groups, hidden] = await Promise.all([db.listSkillGroups(), db.listHiddenSkills()])
    } catch (error) {
      throw new Error(groupError(error))
    }
    return {
      groups,
      hidden,
      candidates: version === undefined ? [] : candidates(await load(version), groups)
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
  const details = detailSource()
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
  return [list, apply, detail]
}
