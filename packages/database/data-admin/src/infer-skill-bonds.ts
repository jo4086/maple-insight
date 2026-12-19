/**
 * 결합(5차 강화 코어·6차 마스터리 코어) 추론 — 분석용, DB에 쓰지 않는다.
 * 근거: packages/game-data/skill/src/fifth/enhancement-core.ts(사용자 정리) + 1.2.421 ms_skill.json + 직업 DB(읽기).
 * 실행: packages/database/data-admin에서 `pnpm exec tsx src/infer-skill-bonds.ts 출력.json`
 * 결과 설명: apps/electron/docs/REQUESTS/skill-bonds.md
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { listJobClasses } from '@maple/db/admin';

import { fifthClassEnhancementMap } from '../../../game-data/skill/src/fifth/enhancement-core';

type Row = { skillID: string; jobID: string; skillName: string; invisible: string };
type Member = { name: string; skillId: string | null };
type Enhancement = { skills: readonly string[]; linkedGroups: readonly (readonly string[])[] };

const output = process.argv[2];
if (!output) throw new Error('출력 JSON 경로를 주세요.');

const skills: Row[] = JSON.parse(readFileSync('../../../data/production/1.2.421/json/ms_skill.json', 'utf8'));
type Job = { key: string; displayName: string; advancements: { jobId: string; stage: unknown }[] };
const jobs = (await listJobClasses()) as unknown as Job[];
const byKey = new Map(jobs.map((j) => [j.key, j]));
// 5차 강화 코어: jobID 40000, skillID 6번째 자리 4
const enh = skills.filter((r) => String(r.jobID) === '40000' && String(r.skillID)[5] === '4').sort((a, b) => Number(a.skillID) - Number(b.skillID));
const out = {
  fifth: {} as Record<string, { name: string; bonds: Member[][] }>,
  sixth: {} as Record<string, { name: string; jobId: string; bonds: { from: readonly string[]; rep: Member; members: Member[]; sure: boolean }[]; newSkills: string[] }>,
  problems: [] as string[],
};
// 「A/B/C 강화」 → [A, B, C]
const targets = (n: string) =>
  n
    .replace(/ 강화$/, '')
    .split('/')
    .map((s) => s.trim());

for (const [key, v] of Object.entries(fifthClassEnhancementMap) as [string, Enhancement][]) {
  const job = byKey.get(key);
  if (!job) {
    out.problems.push(`${key}: 직업 DB에 없음`);
    continue;
  }
  // 같은 이름이 직업마다 따로 있다(파이널 어택 강화 ×6). 이름이 하나뿐인 강화 스킬로 직업 구간을 잡고 가장 가까운 것을 고른다.
  const occ = (n: string) => enh.filter((r) => r.skillName.trim() === n);
  const anchors = v.skills
    .map(occ)
    .filter((o) => o.length === 1)
    .map((o) => Number(o[0].skillID))
    .sort((a, b) => a - b);
  const mid = anchors[Math.floor(anchors.length / 2)];
  const found = new Map<string, Row>();
  if (mid === undefined) out.problems.push(`${key}: 5차 기준 skillID 없음`);
  else
    for (const n of new Set([...v.skills, ...v.linkedGroups.flat()])) {
      const o = occ(n).sort((a, b) => Math.abs(Number(a.skillID) - mid) - Math.abs(Number(b.skillID) - mid))[0];
      if (o && Math.abs(Number(o.skillID) - mid) < 40) found.set(n, o);
    }
  const fifthBonds = v.linkedGroups.map((g) => g.map((n) => ({ name: n, skillId: found.get(n)?.skillID ?? null })));
  for (const g of fifthBonds) for (const m of g) if (!m.skillId) out.problems.push(`${key}: 5차 이름 불일치 「${m.name}」`);
  out.fifth[key] = { name: job.displayName, bonds: fifthBonds.filter((g) => g.length > 1) };

  // 6차: 5차 그룹의 대상 이름 + ' VI'
  const sixthJob = job.advancements.find((a) => String(a.stage) === '6')?.jobId;
  if (!sixthJob) {
    out.problems.push(`${key}: 6차 jobID 없음`);
    continue;
  }
  const six = skills.filter((r) => String(r.jobID) === String(sixthJob));
  const pick = (n: string) => six.find((r) => r.skillName.trim() === n && String(r.invisible) !== 'True') ?? six.find((r) => r.skillName.trim() === n);
  const used = new Set<string>();
  const bonds: (typeof out.sixth)[string]['bonds'] = [];
  for (const g of v.linkedGroups) {
    const ms = g.flatMap(targets).map((t) => ({ name: t + ' VI', skillId: pick(t + ' VI')?.skillID ?? null }));
    for (const m of ms) if (m.skillId) used.add(m.skillId);
    const missing = ms.filter((m) => !m.skillId).map((m) => m.name);
    if (missing.length) out.problems.push(`${key} 6차: VI 없음 ${missing.join(', ')}`);
    // sure: 5차에서 여러 강화 스킬이 묶인 그룹. 아니면 「A/B/C 강화」 한 스킬에서 나온 것(대표 미정).
    if (ms.filter((m) => m.skillId).length > 1) bonds.push({ from: g, rep: ms[0], members: ms.slice(1), sure: g.length > 1 });
  }
  const known = new Set(six.filter((r) => used.has(r.skillID)).map((r) => r.skillName.trim()));
  const extra = six.filter((r) => String(r.invisible) !== 'True' && !used.has(r.skillID)).map((r) => r.skillName.trim());
  out.sixth[key] = { name: job.displayName, jobId: String(sixthJob), bonds, newSkills: [...new Set(extra.filter((n) => !known.has(n)))] };
}
writeFileSync(output, JSON.stringify(out, null, 1));
console.log('problems', out.problems.length);
process.exit(0);
