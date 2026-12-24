import { isDeepStrictEqual } from 'node:util';

import type { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';

type Range = { sinceVersion: string | null; untilVersion: string | null };
type Skill = { skillId: string; skillName: string; position: number };
type Core = Range & Skill & { jobClassKey: string };
type Part = Core & { parentSkillId: string; source: 'doc' | 'manual' };
type Bond = Range & {
  key: string;
  jobClassKey: string;
  tier: 'fifth' | 'sixth';
  kind: 'enhance' | 'fifth_skill' | 'mastery' | 'sixth_skill';
  status: 'confirmed' | 'inferred' | 'rep_pending';
  note: string | null;
  title: string | null;
  iconSkillIds: string[];
  members: (Skill & { jobId: string })[];
};
export type SkillBondSeed = { bonds: Bond[]; parts: Part[]; fifthCores: Core[] };

function checkVersion(value: string) {
  if (typeof value !== 'string' || !/^\d+\.\d+\.\d+(\.\d+)?$/.test(value)) throw new Error('잘못된 버전: ' + value);
}
export function compareSkillBondVersions(a: string, b: string) {
  checkVersion(a);
  checkVersion(b);
  const left = a.split('.').map(BigInt),
    right = b.split('.').map(BigInt);
  for (let i = 0; i < 4; i++) {
    const diff = (left[i] ?? 0n) - (right[i] ?? 0n);
    if (diff) return diff > 0n ? 1 : -1;
  }
  return 0;
}
function checkId(id: string) {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new Error('잘못된 skillID: ' + id);
}
function unique<T>(rows: T[], key: (row: T) => string) {
  const seen = new Set<string>();
  for (const row of rows) {
    const id = key(row);
    if (seen.has(id)) throw new Error('중복: ' + id);
    seen.add(id);
  }
}
const bondKey = (row: Bond) => row.key;
const partKey = (row: Part) => JSON.stringify([row.jobClassKey, row.parentSkillId, row.skillId]);
const coreKey = (row: Core) => JSON.stringify([row.jobClassKey, row.skillId]);

export function validateSkillBondSeed(input: SkillBondSeed) {
  const { bonds, parts, fifthCores } = input;
  unique(bonds, bondKey);
  unique(parts, partKey);
  unique(fifthCores, coreKey);
  for (const { sinceVersion, untilVersion } of [...bonds, ...parts, ...fifthCores]) {
    if (sinceVersion !== null) checkVersion(sinceVersion);
    if (untilVersion !== null) checkVersion(untilVersion);
    if (sinceVersion && untilVersion && compareSkillBondVersions(sinceVersion, untilVersion) >= 0) throw new Error('잘못된 버전 구간');
  }
  for (const b of bonds) {
    if (
      !b.key.trim() ||
      !['fifth', 'sixth'].includes(b.tier) ||
      !['enhance', 'fifth_skill', 'mastery', 'sixth_skill'].includes(b.kind) ||
      !['confirmed', 'inferred', 'rep_pending'].includes(b.status)
    )
      throw new Error('잘못된 결합: ' + b.key);
    if (!b.members.length || b.iconSkillIds.length > 6) throw new Error('잘못된 구성 또는 아이콘 수: ' + b.key);
    b.iconSkillIds.forEach(checkId);
    unique(b.members, (m) => m.skillId);
    b.members.forEach((m, i) => {
      checkId(m.skillId);
      if (m.position !== i) throw new Error('잘못된 구성 순서: ' + b.key);
    });
  }
  for (const part of parts) {
    checkId(part.parentSkillId);
    if (!['doc', 'manual'].includes(part.source)) throw new Error('잘못된 부속 출처');
  }
  for (const row of [...parts, ...fifthCores]) checkId(row.skillId);
  return input;
}

async function readRows(tx: Prisma.TransactionClient): Promise<SkillBondSeed> {
  const range = { jobClassKey: true, sinceVersion: true, untilVersion: true } as const;
  const skill = { skillId: true, skillName: true, position: true } as const;
  const bonds = await tx.skillBond.findMany({
    orderBy: { key: 'asc' },
    select: {
      ...range,
      key: true,
      tier: true,
      kind: true,
      title: true,
      status: true,
      note: true,
      iconSkillIds: true,
      members: { select: { ...skill, jobId: true }, orderBy: { position: 'asc' } },
    },
  });
  const parts = await tx.skillPart.findMany({
    select: { ...range, ...skill, parentSkillId: true, source: true },
    orderBy: [{ jobClassKey: 'asc' }, { parentSkillId: 'asc' }, { position: 'asc' }],
  });
  const fifthCores = await tx.jobFifthSkillCore.findMany({ select: { ...range, ...skill }, orderBy: [{ jobClassKey: 'asc' }, { position: 'asc' }] });
  // 문자열 열의 허용 값은 migration의 CHECK로 제한한다.
  return { bonds: bonds as Bond[], parts: parts as Part[], fifthCores };
}

export async function listSkillBonds({ version }: { version?: string } = {}): Promise<SkillBondSeed> {
  if (version !== undefined) checkVersion(version);
  const rows = await prisma.$transaction(readRows);
  if (version === undefined) return rows;
  const active = ({ sinceVersion, untilVersion }: Range) =>
    (sinceVersion === null || compareSkillBondVersions(sinceVersion, version) <= 0) && (untilVersion === null || compareSkillBondVersions(version, untilVersion) < 0);
  return { bonds: rows.bonds.filter(active), parts: rows.parts.filter(active), fifthCores: rows.fifthCores.filter(active) };
}

type Result = { inserted: string[]; unchanged: string[]; differing: string[]; updated: string[] };
export async function seedSkillBonds(input: SkillBondSeed, { update = false } = {}) {
  validateSkillBondSeed(input);
  return prisma.$transaction(
    async (tx) => {
      const existing = await readRows(tx);
      async function sync<T extends Bond | Part | Core>(
        target: 'bond' | 'part' | 'fifth_core',
        rows: T[],
        stored: T[],
        key: (row: T) => string,
        write: (row: T, exists: boolean) => Promise<unknown>,
      ) {
        const result: Result = { inserted: [], unchanged: [], differing: [], updated: [] };
        const byKey = new Map(stored.map((row) => [key(row), row]));
        for (const after of rows) {
          const targetKey = key(after);
          const before = byKey.get(targetKey);
          if (before && isDeepStrictEqual(before, after)) {
            result.unchanged.push(targetKey);
            continue;
          }
          if (before && !update) {
            result.differing.push(targetKey);
            continue;
          }
          await write(after, !!before);
          await tx.skillBondRevision.create({ data: { target, targetKey, action: 'seed', ...(before ? { before } : {}), after } });
          result[before ? 'updated' : 'inserted'].push(targetKey);
        }
        return result;
      }
      const bonds = await sync('bond', input.bonds, existing.bonds, bondKey, ({ members, ...data }, exists) =>
        exists
          ? tx.skillBond.update({ where: { key: data.key }, data: { ...data, members: { deleteMany: {}, create: members } } })
          : tx.skillBond.create({ data: { ...data, members: { create: members } } }),
      );
      const parts = await sync('part', input.parts, existing.parts, partKey, (data, exists) => {
        const { jobClassKey, parentSkillId, skillId } = data;
        return exists ? tx.skillPart.update({ where: { jobClassKey_parentSkillId_skillId: { jobClassKey, parentSkillId, skillId } }, data }) : tx.skillPart.create({ data });
      });
      const fifthCores = await sync('fifth_core', input.fifthCores, existing.fifthCores, coreKey, (data, exists) => {
        const { jobClassKey, skillId } = data;
        return exists ? tx.jobFifthSkillCore.update({ where: { jobClassKey_skillId: { jobClassKey, skillId } }, data }) : tx.jobFifthSkillCore.create({ data });
      });
      return { bonds, parts, fifthCores };
    },
    { timeout: 60000 },
  );
}
