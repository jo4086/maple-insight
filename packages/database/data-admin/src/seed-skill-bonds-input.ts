import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { compareSkillBondVersions, type SkillBondSeed } from '@maple/db/admin';

import { getGameDataJsonDirectory } from './game-data-path';

type Bond = SkillBondSeed['bonds'][number];
type Member = Omit<Bond['members'][number], 'position'>;
type Generated = {
  bonds: (Pick<Bond, 'key' | 'status' | 'tier'> & { job: string; core?: string; icons?: string[]; members: Member[] })[];
  sixthParts: { job: string; parent: string; source?: string; members: Pick<Member, 'skillId' | 'skillName'>[] }[];
  jobCores: Record<string, { fifthSkill: string[] }>;
};
const unbounded = { sinceVersion: null, untilVersion: null };

function readVersion(directory: string, version: string): SkillBondSeed {
  const data: Generated = JSON.parse(readFileSync(join(directory, version + '.json'), 'utf8'));
  const skills: { skillID: string; skillName: string; invisible: string }[] = JSON.parse(readFileSync(join(getGameDataJsonDirectory(version), 'ms_skill.json'), 'utf8'));
  const visible = new Map(skills.filter((s) => s.invisible === 'False').map((s) => [s.skillID, s.skillName]));
  const bonds = data.bonds.map<Bond>(({ key, job, tier, status, core, icons, members }) => {
    const kind = core?.startsWith('마스터리 · ') ? 'mastery' : core?.startsWith('스킬 코어 · ') ? (tier === 'fifth' ? 'fifth_skill' : 'sixth_skill') : 'enhance';
    if (tier === 'sixth' && kind === 'enhance') throw new Error('알 수 없는 6차 결합: ' + key);
    return {
      ...unbounded,
      key,
      jobClassKey: job,
      tier,
      status,
      kind,
      title: core?.replace(/^(마스터리|스킬 코어) · /, '') ?? null,
      note: null,
      iconSkillIds: icons ?? [],
      members: members.map(({ skillId, skillName, jobId }, position) => ({ skillId, skillName, jobId, position })),
    };
  });
  const parts = data.sixthParts
    .filter((p) => p.source === 'doc')
    .flatMap((p) =>
      p.members.map(({ skillId, skillName }, position) => ({ ...unbounded, jobClassKey: p.job, parentSkillId: p.parent, source: 'doc' as const, skillId, skillName, position })),
    );
  // 문서 부속(스킬 전환 트리거 살생유택 등)은 코어 탭에 보이려고 5차 스킬 코어 목록에 있지만 코어 배정이 아니다.
  const partIds = new Set(parts.map((p) => p.skillId));
  const fifthCores = Object.entries(data.jobCores).flatMap(([jobClassKey, { fifthSkill }]) =>
    fifthSkill.filter((id) => visible.has(id) && !partIds.has(id)).map((skillId, position) => ({ ...unbounded, jobClassKey, skillId, skillName: visible.get(skillId)!, position })),
  );
  return { bonds, parts, fifthCores };
}

// 이전 버전에 있던 행만 연장한다. 사라졌다 다시 등장하면 새 구간이다.
function intervals<T extends { sinceVersion: string | null; untilVersion: string | null }>(
  versions: string[],
  snapshots: T[][],
  keyOf: (row: T) => string,
  content: (row: T) => unknown,
  onRepeat?: (row: T) => void,
) {
  const result: T[] = [];
  const seen = new Set<string>();
  let active = new Map<string, { row: T; signature: string }>();
  snapshots.forEach((rows, i) => {
    const next = new Map<string, { row: T; signature: string }>();
    for (const item of rows) {
      const key = keyOf(item);
      if (next.has(key)) throw new Error('버전 내 중복: ' + versions[i] + ' ' + key);
      const signature = JSON.stringify(content(item));
      const prior = active.get(key);
      if (prior?.signature === signature) {
        prior.row.untilVersion = versions[i + 1] ?? null;
        next.set(key, prior);
        continue;
      }
      const row = { ...item, sinceVersion: i === 0 ? null : versions[i], untilVersion: versions[i + 1] ?? null };
      if (seen.has(key)) {
        if (!onRepeat) throw new Error('같은 키에 여러 구간을 저장할 수 없습니다: ' + key);
        onRepeat(row);
      }
      seen.add(key);
      result.push(row);
      next.set(key, { row, signature });
    }
    active = next;
  });
  return result;
}

export function buildSkillBondSeed(): SkillBondSeed {
  const directory = resolve(process.cwd(), '../../../apps/electron/src/main/services/skill-bonds/versions');
  const versions = readdirSync(directory)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort(compareSkillBondVersions);
  if (!versions.length) throw new Error('스킬 결합 버전 파일이 없습니다.');
  const snapshots = versions.map((v) => readVersion(directory, v));
  return {
    bonds: intervals(
      versions,
      snapshots.map((s) => s.bonds),
      (b) => b.key,
      (b) => [b.kind, b.title, b.iconSkillIds, b.status, b.members.map((m) => m.skillId)],
      (b) => {
        b.key += '@' + b.sinceVersion;
      },
    ),
    parts: intervals(
      versions,
      snapshots.map((s) => s.parts),
      (p) => JSON.stringify([p.jobClassKey, p.parentSkillId, p.skillId]),
      (p) => p,
    ),
    fifthCores: intervals(
      versions,
      snapshots.map((s) => s.fifthCores),
      (c) => JSON.stringify([c.jobClassKey, c.skillId]),
      (c) => c,
    ),
  };
}
