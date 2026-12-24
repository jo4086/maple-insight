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

/**
 * 스킬 목록 필터. 숨김(hidden)과 invisible은 다른 축이다.
 * - show: 숨김 항목도 보인다
 * - hideInvisible: invisible이 True인 스킬을 뺀다(invisibleCount는 빼기 전 개수)
 * - empty: 설명이 없는 스킬만
 */
export function filterSkills<T extends Pick<SkillSummary, 'skillId' | 'skillDesc' | 'invisible'>>(
  skills: T[],
  hidden: Set<string>,
  show: boolean,
  hideInvisible: boolean,
  empty: boolean,
  /** 인게임에서 늘 가진 고정 스킬(0차 초보자·공용 스킬): 숨김·invisible 거르기와 상관없이 보인다. */
  pinned: Set<string> = new Set()
) {
  const matches = skills.filter((s) => !empty || !s.skillDesc?.trim())
  const visible = matches.filter((s) => pinned.has(s.skillId) || !hidden.has(s.skillId))
  const shown = show ? matches : visible
  return {
    filteredSkills: hideInvisible
      ? shown.filter((s) => pinned.has(s.skillId) || !s.invisible)
      : shown,
    hiddenCount: matches.length - visible.length,
    invisibleCount: shown.filter((s) => s.invisible).length
  }
}

/**
 * 스킬 목록의 숨기기·보이기. 목록의 숨김은 인게임에서 안 보이는 스킬의 개별 제외다(사용자 결정 2026-12-20).
 * 묶음 숨김(계산 무관 표시)은 목록에서 쓰지 않는다. 묶음 구성 스킬을 숨기면 묶음에서 빼고 제외한다.
 */
export function listVisibilityAction(
  skills: SkillGroupMember[],
  owners: Map<string, SkillGroup>,
  excluded: Set<string>,
  hide: boolean
): GroupAction {
  const targets = skills.filter((s) => excluded.has(s.skillId) !== hide)
  if (!hide) return { changes: { showSkills: targets.map((s) => s.skillId) } }
  const removed = new Map<SkillGroup, string[]>()
  for (const s of targets) {
    const group = owners.get(s.skillId)
    if (group) removed.set(group, [...(removed.get(group) ?? []), s.skillId])
  }
  const all = [...removed].filter(([g, ids]) => ids.length === g.members.length)
  const some = [...removed].filter(([g, ids]) => ids.length < g.members.length)
  return {
    changes: {
      ...(all.length && { delete: all.map(([g]) => target(g)) }),
      ...(some.length && {
        update: some.map(([g, ids]) => ({ ...target(g), removeMembers: ids }))
      }),
      hideSkills: targets.map((s) => ({ ...member(s), reason: '인게임 미노출' }))
    }
  }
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
