import type { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';

export type SkillGroupMember = { skillId: string; skillName: string; jobId: string };
type Target = { key: string; expectedRevision: number };
type Visibility = Target & { reason?: string | null };
export type SkillGroupChanges = {
  create?: { name: string; members: SkillGroupMember[]; hidden?: boolean; hiddenReason?: string | null; note?: string | null }[];
  update?: (Target & { name?: string; note?: string | null; addMembers?: SkillGroupMember[]; removeMembers?: string[] })[];
  delete?: Target[];
  hideGroups?: Visibility[];
  showGroups?: Visibility[];
  hideSkills?: (SkillGroupMember & { reason?: string | null })[];
  showSkills?: string[];
};

export class SkillGroupValidationError extends Error {
  constructor(
    readonly item: string,
    message: string,
  ) {
    super(`${item}: ${message}`);
    this.name = 'SkillGroupValidationError';
  }
}

export class SkillGroupConflictError extends Error {
  constructor(
    readonly key: string,
    readonly expectedRevision: number,
    readonly actualRevision: number,
  ) {
    super(`${key}: expected revision ${expectedRevision}, found ${actualRevision}`);
    this.name = 'SkillGroupConflictError';
  }
}

const groupSelect = {
  key: true,
  name: true,
  hidden: true,
  hiddenReason: true,
  note: true,
  revision: true,
  updatedAt: true,
  members: { select: { skillId: true, skillName: true, jobId: true }, orderBy: { skillId: 'asc' } },
} as const;

export type SkillGroup = {
  key: string;
  name: string;
  hidden: boolean;
  hiddenReason: string | null;
  note: string | null;
  revision: number;
  updatedAt: Date;
  members: SkillGroupMember[];
};
export type HiddenSkill = { skillId: string; skillName: string; jobId: string; reason: string | null };

function groups(db: Prisma.TransactionClient): Promise<SkillGroup[]> {
  return db.skillGroup.findMany({ select: groupSelect, orderBy: { key: 'asc' } });
}

function hiddenSkills(db: Prisma.TransactionClient): Promise<HiddenSkill[]> {
  return db.hiddenSkill.findMany({
    select: { skillId: true, skillName: true, jobId: true, reason: true },
    orderBy: { skillId: 'asc' },
  });
}

export function listSkillGroups(): Promise<SkillGroup[]> {
  return groups(prisma);
}

export function listHiddenSkills(): Promise<HiddenSkill[]> {
  return hiddenSkills(prisma);
}

function check(condition: unknown, item: string, message: string): asserts condition {
  if (!condition) throw new SkillGroupValidationError(item, message);
}

function skillId(id: string, path: string) {
  check(typeof id === 'string' && /^[0-9]+$/.test(id), path, 'expected numeric skillId');
  return id;
}

function member(value: SkillGroupMember, path: string): SkillGroupMember {
  check(value && typeof value.skillName === 'string' && typeof value.jobId === 'string', path, 'expected skillName and jobId');
  return { skillId: skillId(value.skillId, path), skillName: value.skillName, jobId: value.jobId };
}

function members(values: SkillGroupMember[], path: string) {
  check(Array.isArray(values), path, 'expected members');
  const seen = new Set<string>();
  return values.map((value, i) => {
    const entry = member(value, `${path}[${i}]`);
    check(!seen.has(entry.skillId), path, `duplicate skillId ${entry.skillId}`);
    seen.add(entry.skillId);
    return entry;
  });
}

function name(value: string, path: string) {
  check(typeof value === 'string' && value.trim(), path, 'expected non-empty name');
  return value.trim();
}

function optionalText(value: string | null | undefined, path: string) {
  check(value == null || typeof value === 'string', path, 'expected text');
  return value?.trim() || null;
}

function normalize(input: SkillGroupChanges) {
  check(input && typeof input === 'object' && !Array.isArray(input), 'changes', 'expected object');
  for (const [field, value] of Object.entries(input)) {
    check(value === undefined || Array.isArray(value), field, 'expected array');
  }
  function target(value: Target, path: string) {
    check(value && typeof value.key === 'string' && /^g[0-9]+$/.test(value.key), path, 'invalid key');
    check(Number.isSafeInteger(value.expectedRevision) && value.expectedRevision > 0, path, 'invalid expectedRevision');
    return { key: value.key, expectedRevision: value.expectedRevision };
  }
  function visibility(values: Visibility[], field: string) {
    return values.map((v, i) => {
      const path = `${field}[${i}]`;
      return { ...target(v, path), reason: optionalText(v.reason, path) };
    });
  }
  return {
    create: (input.create ?? []).map((v, i) => {
      const path = `create[${i}]`;
      const items = members(v?.members, path);
      // 구성 1개는 「단독」: 이름만 같은 다른 스킬과 묶지 않기로 확정한 스킬이다.
      check(items.length >= 1, path, 'expected at least one member');
      const first = items.map((m) => m.skillId).reduce((a, b) => (BigInt(a) < BigInt(b) || (BigInt(a) === BigInt(b) && a < b) ? a : b));
      check(v.hidden === undefined || typeof v.hidden === 'boolean', path, 'expected boolean hidden');
      const hidden = v.hidden === true;
      return {
        key: 'g' + first,
        name: name(v.name, path),
        members: items,
        hidden,
        hiddenReason: hidden ? optionalText(v.hiddenReason, path) : null,
        note: optionalText(v.note, path),
      };
    }),
    update: (input.update ?? []).map((v, i) => {
      const path = `update[${i}]`;
      const ref = target(v, path);
      const remove = v.removeMembers === undefined ? [] : v.removeMembers;
      check(Array.isArray(remove), path, 'expected removeMembers array');
      return {
        ...ref,
        name: v.name === undefined ? undefined : name(v.name, path),
        note: v.note === undefined ? undefined : optionalText(v.note, path),
        add: members(v.addMembers === undefined ? [] : v.addMembers, path),
        remove: remove.map((id) => skillId(id, path)),
      };
    }),
    delete: (input.delete ?? []).map((v, i) => target(v, `delete[${i}]`)),
    hideGroups: visibility(input.hideGroups ?? [], 'hideGroups'),
    showGroups: visibility(input.showGroups ?? [], 'showGroups'),
    hideSkills: (input.hideSkills ?? []).map((v, i) => {
      const path = `hideSkills[${i}]`;
      return { ...member(v, path), reason: optionalText(v.reason, path) };
    }),
    showSkills: (input.showSkills ?? []).map((id, i) => skillId(id, `showSkills[${i}]`)),
  };
}

type Action = 'create' | 'update' | 'members' | 'delete' | 'hide' | 'show';

export async function applySkillGroupChanges(input: SkillGroupChanges) {
  const changes = normalize(input);
  return prisma.$transaction(
    async (tx) => {
      // 소속과 개별 숨김 사이에는 테이블을 가로지르는 unique 제약을 둘 수 없다.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(1968599473, 3604)`;
      const current = new Map((await groups(tx)).map((g) => [g.key, g]));
      const revisions = new Map([...current].map(([key, g]) => [key, g.revision]));
      const owners = new Map<string, string>();
      for (const group of current.values()) {
        for (const m of group.members) owners.set(m.skillId, group.key);
      }
      const hidden = new Map((await hiddenSkills(tx)).map((s) => [s.skillId, s]));
      const changedGroups = new Map<string, SkillGroup>();
      let changed = 0;
      let unchanged = 0;

      function get({ key, expectedRevision }: Target) {
        const group = current.get(key);
        const actual = revisions.get(key) ?? 0;
        if (!group || actual !== expectedRevision) throw new SkillGroupConflictError(key, expectedRevision, group ? actual : 0);
        return group;
      }

      async function save(action: Action, before: SkillGroup | undefined, after: SkillGroup | undefined) {
        const key = (after ?? before)!.key;
        if (after) {
          after.members.sort((a, b) => a.skillId.localeCompare(b.skillId));
          after.updatedAt = new Date();
          // updated_at은 DB(@updatedAt)가 정한다.
          const { members, updatedAt: _updatedAt, ...fields } = after;
          if (!before) {
            await tx.skillGroup.create({ data: { ...fields, members: { create: members } } });
          } else {
            const additions = members.filter((m) => !owners.has(m.skillId));
            const ids = new Set(members.map((m) => m.skillId));
            const removed = before.members.filter((m) => !ids.has(m.skillId)).map((m) => m.skillId);
            await tx.skillGroup.update({
              where: { key },
              data: {
                ...fields,
                members: {
                  deleteMany: removed.length ? { skillId: { in: removed } } : undefined,
                  create: additions.length ? additions : undefined,
                },
              },
            });
          }
          current.set(key, after);
          changedGroups.set(key, after);
        } else {
          await tx.skillGroup.delete({ where: { key } });
          current.delete(key);
          changedGroups.delete(key);
        }
        for (const m of before?.members ?? []) owners.delete(m.skillId);
        for (const m of after?.members ?? []) owners.set(m.skillId, key);
        await tx.skillGroupRevision.create({ data: { groupKey: key, action, before, after } });
        changed++;
      }

      const show = async (before: HiddenSkill) => {
        const { skillId } = before;
        await tx.hiddenSkill.delete({ where: { skillId } });
        await tx.hiddenSkillRevision.create({ data: { skillId, action: 'show', before } });
        hidden.delete(skillId);
      };

      async function absorb(key: string, additions: SkillGroupMember[]) {
        let moved = false;
        let reason: string | null = null;
        for (const { skillId } of additions) {
          check(!owners.has(skillId), key, `${skillId} already belongs to ${owners.get(skillId)}`);
          const entry = hidden.get(skillId);
          if (entry) {
            await show(entry);
            moved = true;
            reason ??= entry.reason;
          }
        }
        return moved ? { hidden: true, hiddenReason: reason } : undefined;
      }

      for (const ref of changes.delete) await save('delete', get(ref), undefined);
      for (const patch of changes.update) {
        const before = get(patch);
        const { key, add, remove } = patch;
        const remaining = new Map(before.members.map((m) => [m.skillId, m]));
        for (const id of remove) check(remaining.delete(id), key, `not a member: ${id}`);
        check(remaining.size + add.length >= 1, key, 'expected at least one member');
        const visibility = await absorb(key, add);
        const name = patch.name ?? before.name;
        const note = patch.note === undefined ? before.note : patch.note;
        const membership = add.length || remove.length;
        if (!membership && name === before.name && note === before.note) {
          unchanged++;
          continue;
        }
        await save(membership ? 'members' : 'update', before, {
          ...before,
          ...(!before.hidden && visibility),
          name,
          note,
          members: [...remaining.values(), ...add],
          revision: before.revision + 1,
        });
      }
      for (const group of changes.create) {
        check(!current.has(group.key), group.key, 'group key already exists');
        const visibility = await absorb(group.key, group.members);
        await save('create', undefined, { ...group, revision: 1, updatedAt: new Date(), ...(!group.hidden && visibility) });
      }
      for (const [hide, entries] of [
        [true, changes.hideGroups],
        [false, changes.showGroups],
      ] as const) {
        for (const ref of entries) {
          const before = get(ref);
          const hiddenReason = hide ? ref.reason : null;
          if (before.hidden === hide && before.hiddenReason === hiddenReason) {
            unchanged++;
            continue;
          }
          await save(hide ? 'hide' : 'show', before, { ...before, hidden: hide, hiddenReason, revision: before.revision + 1 });
        }
      }
      for (const after of changes.hideSkills) {
        const { skillId } = after;
        check(!owners.has(skillId), skillId, `belongs to ${owners.get(skillId)}`);
        const before = hidden.get(skillId);
        if (before && before.reason === after.reason && before.skillName === after.skillName && before.jobId === after.jobId) {
          unchanged++;
          continue;
        }
        await tx.hiddenSkill.upsert({ where: { skillId }, create: after, update: after });
        await tx.hiddenSkillRevision.create({ data: { skillId, action: 'hide', before, after } });
        hidden.set(skillId, after);
        changed++;
      }
      for (const id of changes.showSkills) {
        check(!owners.has(id), id, `belongs to ${owners.get(id)}`);
        const before = hidden.get(id);
        if (!before) {
          unchanged++;
          continue;
        }
        await show(before);
        changed++;
      }
      return { groups: [...changedGroups.values()], changed, unchanged };
    },
    { timeout: 60000 },
  );
}
