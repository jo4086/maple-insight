import { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';

/**
 * REQ004 링크 스킬 repository.
 *
 * 링크 스킬 하나에 보유 직업 본인용(owner, 0차 jobID: 800000 미만)과 넘겨받은 직업용(receiver, 800000 이상) skillID를 잇는다.
 * 같은 이름이라도 3레벨 초월 효과가 달라 두 skillID를 하나로 묶지 않고 관계로 둔다.
 */

export const LINK_SKILL_ROLES = ['owner', 'receiver'] as const;
export type LinkSkillRole = (typeof LINK_SKILL_ROLES)[number];
export type LinkSkillMember = { skillId: string; skillName: string; jobId: string; role: LinkSkillRole; variant: string | null };
export type LinkSkillInput = { name: string; jobGroup: string; job: string; note?: string | null; members: LinkSkillMember[] };
export type LinkSkill = LinkSkillInput & { sortOrder: number; note: string | null; updatedAt: Date };

export class LinkSkillValidationError extends Error {
  constructor(
    readonly item: string,
    message: string,
  ) {
    super(`${item ? item + ': ' : ''}${message}`);
    this.name = 'LinkSkillValidationError';
  }
}

function fail(item: string, message: string): never {
  throw new LinkSkillValidationError(item, message);
}

function text(value: unknown, item: string, field: string) {
  if (typeof value !== 'string' || !value.trim()) fail(item, `expected ${field}`);
  return value.trim();
}

/** transaction 전에 입력 전체를 검사한다. 이름과 skillID는 입력 안에서 유일해야 한다. */
export function validateLinkSkills(input: unknown): LinkSkillInput[] {
  if (!Array.isArray(input)) fail('', 'expected a list');
  const names = new Set<string>();
  const ids = new Set<string>();
  return input.map((raw: Partial<LinkSkillInput>, i) => {
    const item = `links[${i}]`;
    const name = text(raw?.name, item, 'name');
    if (names.has(name)) fail(item, `duplicate name: ${name}`);
    names.add(name);
    if (!Array.isArray(raw.members) || !raw.members.length) fail(item, 'expected members');
    const members = raw.members.map((m, j) => {
      const path = `${item}.members[${j}]`;
      const skillId = text(m?.skillId, path, 'skillId');
      if (!/^[0-9]+$/.test(skillId)) fail(path, 'invalid skillId');
      if (ids.has(skillId)) fail(path, `duplicate skillId: ${skillId}`);
      ids.add(skillId);
      if (!LINK_SKILL_ROLES.includes(m.role)) fail(path, 'invalid role');
      if (m.variant !== null && m.variant !== undefined && typeof m.variant !== 'string') fail(path, 'invalid variant');
      return { skillId, skillName: text(m.skillName, path, 'skillName'), jobId: text(m.jobId, path, 'jobId'), role: m.role, variant: m.variant?.trim() || null };
    });
    if (!members.some((m) => m.role === 'owner') || !members.some((m) => m.role === 'receiver')) fail(item, 'expected owner and receiver members');
    return { name, jobGroup: text(raw.jobGroup, item, 'jobGroup'), job: text(raw.job, item, 'job'), note: raw.note?.trim() || null, members };
  });
}

const select = {
  name: true,
  jobGroup: true,
  job: true,
  sortOrder: true,
  note: true,
  updatedAt: true,
  members: { select: { skillId: true, skillName: true, jobId: true, role: true, variant: true }, orderBy: { skillId: 'asc' } },
} satisfies Prisma.LinkSkillSelect;

export async function listLinkSkills(): Promise<LinkSkill[]> {
  const rows = await prisma.linkSkill.findMany({ select, orderBy: { sortOrder: 'asc' } });
  return rows.map((row) => ({ ...row, members: row.members.map((m) => ({ ...m, role: m.role as LinkSkillRole })) }));
}

export type SeedLinkSkillsResult = { inserted: string[]; unchanged: string[]; differing: string[] };

function sameLink(a: LinkSkillInput & { sortOrder: number }, b: LinkSkillInput & { sortOrder: number }) {
  const key = (l: typeof a) =>
    JSON.stringify([l.jobGroup, l.job, l.sortOrder, l.note ?? null, [...l.members].sort((x, y) => x.skillId.localeCompare(y.skillId)).map((m) => [m.skillId, m.skillName, m.jobId, m.role, m.variant])]);
  return key(a) === key(b);
}

/** 확정 목록을 이름 기준으로 멱등 seed한다. 이미 있는 링크는 덮어쓰지 않고 다르면 보고만 한다. */
export async function seedLinkSkills(input: unknown): Promise<SeedLinkSkillsResult> {
  const links = validateLinkSkills(input);
  return prisma.$transaction(async (tx) => {
    const result: SeedLinkSkillsResult = { inserted: [], unchanged: [], differing: [] };
    const existing = new Map((await tx.linkSkill.findMany({ select })).map((l) => [l.name, l]));
    const taken = new Map((await tx.linkSkillMember.findMany({ select: { skillId: true, link: { select: { name: true } } } })).map((m) => [m.skillId, m.link.name]));
    for (const [i, link] of links.entries()) {
      const wanted = { ...link, sortOrder: i };
      const current = existing.get(link.name);
      if (current) {
        (sameLink(wanted, { ...current, members: current.members.map((m) => ({ ...m, role: m.role as LinkSkillRole })) }) ? result.unchanged : result.differing).push(link.name);
        continue;
      }
      for (const m of link.members) {
        const owner = taken.get(m.skillId);
        if (owner) fail(link.name, `${m.skillId} already belongs to ${owner}`);
      }
      await tx.linkSkill.create({
        data: { name: link.name, jobGroup: link.jobGroup, job: link.job, sortOrder: i, note: link.note ?? null, members: { create: link.members } },
      });
      result.inserted.push(link.name);
    }
    return result;
  });
}
