import type { SkillSummary } from '../../../../shared/skill-data'
import {
  target,
  type Candidate,
  type GroupData,
  type GroupAction,
  type GroupResult,
  type SkillGroup,
  type SkillGroupMember,
  type SkillGroupChanges
} from '../../../../shared/skill-groups'

function member({ skillId, skillName, jobId }: SkillGroupMember) {
  return { skillId, skillName, jobId }
}

export function createAction(rows: Candidate[], hideCreated: boolean): GroupAction {
  return {
    changes: { create: rows.map(({ name, members }) => ({ name, members: members.map(member) })) },
    hideCreated
  }
}
/** 고른 스킬을 하나씩 「단독」(구성 1개 묶음)으로 확정한다. 이름만 같은 다른 스킬과 묶지 않는다. */
export function singleAction(rows: Candidate[]): GroupAction {
  return {
    changes: {
      create: rows.flatMap(({ name, members }) =>
        members.map((m) => ({ name, members: [member(m)] }))
      )
    }
  }
}
export function simpleCandidates(rows: Candidate[]) {
  return rows.filter((row) => row.kind !== 'diff').map((row) => row.name)
}

export function visibility(data: GroupData) {
  const owners = new Map<string, SkillGroup>()
  const hidden = new Set(data.hidden.map((s) => s.skillId))
  for (const group of data.groups)
    for (const m of group.members) {
      owners.set(m.skillId, group)
      if (group.hidden) hidden.add(m.skillId)
    }
  return { owners, hidden }
}

export function filterSkills<T extends Pick<SkillSummary, 'skillId' | 'skillDesc' | 'invisible'>>(
  skills: T[],
  hidden: Set<string>,
  show: boolean,
  invisible: boolean,
  empty: boolean
) {
  const matches = skills.filter(
    (s) => (!invisible || s.invisible) && (!empty || !s.skillDesc?.trim())
  )
  const visible = matches.filter((s) => !hidden.has(s.skillId))
  return { filteredSkills: show ? matches : visible, hiddenCount: matches.length - visible.length }
}

export function visibilityAction(
  skills: SkillGroupMember[],
  state: ReturnType<typeof visibility>,
  hide: boolean
): GroupAction {
  const groups = new Set<SkillGroup>(),
    singles: SkillGroupMember[] = []
  for (const skill of skills) {
    if (state.hidden.has(skill.skillId) === hide) continue
    const owner = state.owners.get(skill.skillId)
    if (owner) groups.add(owner)
    else singles.push(member(skill))
  }
  const refs = [...groups].map(target)
  return {
    changes: hide
      ? { hideGroups: refs, hideSkills: singles }
      : { showGroups: refs, showSkills: singles.map((s) => s.skillId) }
  }
}

// Use returned revisions, so another writer's later changes cannot be silently reversed.
export function inverse(
  before: GroupData,
  { changes }: GroupAction,
  result: GroupResult
): GroupAction {
  const previous = new Map(before.groups.map((g) => [g.key, g]))
  const deleted = new Set(changes.delete?.map((g) => g.key))
  const restore = before.groups.filter((g) => deleted.has(g.key))
  const absorbed = new Set(changes.showSkills)
  const undo: SkillGroupChanges = {
    create: restore.map(({ name, members }) => ({ name, members })),
    showSkills: changes.hideSkills?.map((m) => m.skillId)
  }
  for (const group of result.groups) {
    const old = previous.get(group.key)
    const ref = target(group)
    if (!old) {
      ;(undo.delete ??= []).push(ref)
      group.members.forEach((m) => absorbed.add(m.skillId))
      continue
    }
    if (old.hidden !== group.hidden) {
      if (old.hidden) (undo.hideGroups ??= []).push({ ...ref, reason: old.hiddenReason })
      else (undo.showGroups ??= []).push(ref)
    }
    const patch = changes.update?.find((p) => p.key === group.key)
    // 묶음에서 빼서 제외한 스킬을 되돌리면 서버는 숨김에서 옮겨 온 것으로 보고 묶음을 숨긴다. 원래대로 보이게 한다.
    const excluded = new Set(changes.hideSkills?.map((m) => m.skillId))
    if (!old.hidden && patch?.removeMembers?.some((id) => excluded.has(id)))
      (undo.showGroups ??= []).push(ref)
    if (patch) {
      patch.addMembers?.forEach((m) => absorbed.add(m.skillId))
      ;(undo.update ??= []).push({
        ...ref,
        name: old.name,
        removeMembers: patch.addMembers?.map((m) => m.skillId),
        addMembers: old.members.filter((m) => patch.removeMembers?.includes(m.skillId))
      })
    }
  }
  undo.hideSkills = before.hidden.filter((m) => absorbed.has(m.skillId))
  return { changes: undo, restore: restore.length ? restore : undefined }
}
/** 펼친 묶음의 구성 스킬에 할 일. 체크한 구성을 묶음에서 빼고 단독·제외·새 묶음으로 옮긴다. */
export function memberAction(
  group: SkillGroup,
  picked: SkillGroupMember[],
  to: 'release' | 'single' | 'exclude' | 'split'
): GroupAction {
  const ref = target(group)
  const all = picked.length === group.members.length
  const members = picked.map(({ skillId, skillName, jobId }) => ({ skillId, skillName, jobId }))
  return {
    changes: {
      ...(all
        ? { delete: [ref] }
        : { update: [{ ...ref, removeMembers: members.map((m) => m.skillId) }] }),
      ...(to === 'single' && {
        create: members.map((m) => ({ name: m.skillName || group.name, members: [m] }))
      }),
      ...(to === 'split' && { create: [{ name: members[0].skillName || group.name, members }] }),
      ...(to === 'exclude' && { hideSkills: members.map((m) => ({ ...m, reason: '제외' })) })
    }
  }
}
