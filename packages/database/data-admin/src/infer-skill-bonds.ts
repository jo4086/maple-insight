/**
 * 결합(5차 강화 코어·6차 마스터리 코어) 추론 — 분석용, DB에 쓰지 않는다.
 * 근거: 사용자 정리 문서 packages/game-data/skill/src/fifth/md/enhancement-core.md(2026-12-22, 직업마다 코어 6개)
 *       + 1.2.422 ms_skill.json + 직업 DB(읽기).
 * 실행: packages/database/data-admin에서 `pnpm exec tsx src/infer-skill-bonds.ts <결합 JSON 경로>`
 *       (Electron 임시 데이터: apps/electron/src/main/services/skill-bonds/inferred-bonds.json)
 * 결과 설명: apps/electron/docs/REQUESTS/skill-bonds.md
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { listJobClasses } from '@maple/db/admin';

const VERSION = '1.2.422';
const output = process.argv[2];
if (!output) throw new Error('출력 JSON 경로를 주세요.');

type Row = { skillID: string; jobID: string; skillName: string; invisible: string };
type Enh = Row & { pos: number };
type Job = { key: string; displayName: string; advancements: { jobId: string; stage: unknown }[] };
type Member = { skillId: string; skillName: string; jobId: string };
type Bond = { key: string; tier: 'fifth' | 'sixth'; job: string; jobName: string; status: 'inferred' | 'rep_pending'; core: string; members: Member[] };

const skills: Row[] = JSON.parse(readFileSync(`../../../data/production/${VERSION}/json/ms_skill.json`, 'utf8'));
const md = readFileSync('../../game-data/skill/src/fifth/md/enhancement-core.md', 'utf8');
const jobs = (await listJobClasses()) as unknown as Job[];
const problems: string[] = [];

// ── 문서 읽기: `## 직업` 아래 표 `| 코어 | 차수 | 스킬 | …`. [n]은 각주 표시라 지운다.
const clean = (s: string) => s.replace(/\[\d+\]/g, '').trim();
type Core = { core: string; skills: string[] };
const doc: { name: string; cores: Core[] }[] = [];
for (const line of md.split('\n')) {
  if (line.startsWith('## ')) doc.push({ name: line.slice(3).trim(), cores: [] });
  else if (line.startsWith('|') && doc.length && !/^\|\s*:?-/.test(line)) {
    const c = line.trim().replace(/^\||\|$/g, '').split('|').map(clean);
    if (c[0] === '코어') continue;
    const job = doc[doc.length - 1];
    const core = job.cores.find((x) => x.core === c[0]) ?? (job.cores.push({ core: c[0], skills: [] }), job.cores[job.cores.length - 1]);
    // 제로 표는 차수 칸이 없어 3번째 칸이 % 값이다.
    if (c[2] && !/^[\d.]+%$/.test(c[2])) core.skills.push(c[2]);
  }
}

// 이름 비교: 공백 무시, 쉬→시·쉐→셰(문서·원본 표기 차이). 「A /B 강화」 → [A, B]
const norm = (s: string) => s.replace(/\s+/g, '').replaceAll('쉬', '시').replaceAll('쉐', '셰');
const targets = (n: string) =>
  n
    .trim()
    .replace(/\s*강화(\s*강화)?$/, '')
    .split('/')
    .map(norm)
    .filter(Boolean);

// 5차 강화 코어: jobID 40000, skillID 6번째 자리 4. 같은 직업의 강화는 파일에서 이어져 있다(1차 스킬이 앞).
const enh: Enh[] = skills.map((r, pos) => ({ ...r, pos })).filter((r) => String(r.jobID) === '40000' && String(r.skillID)[5] === '4');
const byTarget = new Map<string, Enh[]>();
for (const r of enh) for (const t of targets(r.skillName)) byTarget.set(t, [...(byTarget.get(t) ?? []), r]);
function find(t: string): Enh[] {
  const exact = byTarget.get(t);
  if (exact) return exact;
  // 문서가 줄인 이름(「흉몽」 → 「잊혀지지 않는 흉몽」, 「어시스트 : 어나더 바이트」 → 「어나더 바이트」)
  return [...byTarget].filter(([k]) => k.length >= 2 && (k.endsWith(t) || t.endsWith(k) || k.startsWith(t))).flatMap(([, v]) => v);
}

// 직업 이름 → 직업 DB (문서 표기 차이)
const ALIAS: Record<string, string> = { 듀얼블레이드: '듀얼블레이더', 캐논슈터: '캐논마스터' };
const jobOf = (name: string) => {
  const n = norm(name.replace(/\(\d[\d.]* [^)]*\)/, ''));
  return jobs.find((j) => norm(j.displayName) === (ALIAS[n] ?? n));
};

// ── 1단계: 코어마다 대상 이름과 후보. 같은 직업이 두 번 나오면(배틀메이지) 처음 것만 쓴다.
type Req = { job: Job; core: string; target: string; seg: [number, number]; cands: Enh[] };
const reqs: Req[] = [];
const plan: { job: Job; cores: { core: string; targets: string[] }[] }[] = [];
for (const d of doc) {
  const job = jobOf(d.name);
  if (!job) {
    problems.push(`직업 DB에 없음: ${d.name}`);
    continue;
  }
  if (plan.some((p) => p.job === job)) {
    problems.push(`${d.name}: 문서에 두 번 나옴(처음 것만 씀)`);
    continue;
  }
  // 모든 직업은 5차 강화 코어가 6개다(사용자 확인 2026-12-22). 다르면 문서의 코어 이름이 틀린 것이다.
  if (d.cores.length !== 6) problems.push(`${d.name}: 코어 ${d.cores.length}개(6개여야 함) — ${d.cores.map((c) => c.core).join(', ')}`);
  const unique = d.cores.flatMap((c) => targets(c.core)).flatMap((t) => (byTarget.get(t)?.length === 1 ? [byTarget.get(t)![0].pos] : []));
  const seg: [number, number] = [Math.min(...unique), Math.max(...unique)];
  const cores = d.cores.map((c) => {
    let ts = [...new Set([...targets(c.core), ...c.skills.flatMap((s) => s.split('/').map(norm))])];
    // 「탤런트 오브 팬텀 시프 I~IV」 → I·II·III·IV
    if (ts.some((t) => t.includes('탤런트')))
      ts = [...ts.filter((t) => !t.includes('탤런트')), ...['I', 'II', 'III', 'IV'].map((x) => norm('탤런트 오브 팬텀시프 ' + x))];
    const named = new Set(targets(c.core));
    const found = ts.filter((t) => {
      const cands = find(t);
      // 표의 스킬 칸(「질풍/태풍」)은 강화가 따로 없을 수 있다. 코어 이름의 스킬만 문제로 본다.
      if (!cands.length && named.has(t)) problems.push(`${job.displayName} 「${c.core}」: 원본에 없는 이름 ${t}`);
      if (cands.length) reqs.push({ job, core: c.core, target: t, seg, cands });
      return cands.length > 0;
    });
    if (!found.length) problems.push(`${job.displayName} 「${c.core}」: 원본 강화 스킬을 하나도 찾지 못함`);
    return { core: c.core, targets: found };
  });
  plan.push({ job, cores });
}

// ── 2단계: 같은 이름 강화가 여러 개면(파이널 어택 강화 ×6) 직업 구간에 가까운 것부터 하나씩 나눠 갖는다.
// 구간 = 이름이 하나뿐인 강화들의 파일 위치 처음~끝. 구간 밖이면 앞쪽을 조금 더 가깝게 본다.
const dist = (pos: number, [lo, hi]: [number, number]) => (pos < lo ? lo - pos : pos > hi ? pos - hi + 0.5 : 0);
const pairs = reqs.flatMap((r, i) => r.cands.map((x) => ({ d: dist(x.pos, r.seg), i, x }))).sort((a, b) => a.d - b.d);
const got = new Map<number, Enh>();
const owner = new Map<string, string>();
for (const { i, x } of pairs) {
  if (got.has(i)) continue;
  const who = reqs[i].job.key + '|' + reqs[i].core;
  const taken = owner.get(x.skillID);
  if (taken && taken !== who && reqs[i].cands.length > 1) continue;
  got.set(i, x);
  owner.set(x.skillID, who);
}
reqs.forEach((r, i) => {
  if (!got.has(i)) {
    // 후보가 모두 다른 코어 몫이면 가장 가까운 것을 같이 쓰고 문제로 남긴다.
    const x = [...r.cands].sort((a, b) => dist(a.pos, r.seg) - dist(b.pos, r.seg))[0];
    got.set(i, x);
    problems.push(`${r.job.displayName} 「${r.core}」: ${r.target} → ${x.skillID}를 ${owner.get(x.skillID)}와 같이 씀`);
  }
  const x = got.get(i)!;
  if (dist(x.pos, r.seg) > 3) problems.push(`${r.job.displayName} 「${r.core}」: ${r.target} → ${x.skillID} 직업 구간 밖`);
});

const fifthOf = (job: Job, core: string) => [
  ...new Map(reqs.flatMap((r, i) => (r.job === job && r.core === core ? [got.get(i)!] : [])).map((x) => [x.skillID, x])).values(),
];
const member = (r: Row): Member => ({ skillId: String(r.skillID), skillName: r.skillName.trim(), jobId: String(r.jobID) });
const bonds: Bond[] = [];
for (const { job, cores } of plan) {
  const sixthJob = job.advancements.find((a) => String(a.stage) === '6')?.jobId;
  const six = skills.filter((r) => String(r.jobID) === String(sixthJob));
  const pick = (n: string) => six.find((r) => norm(r.skillName) === n && String(r.invisible) !== 'True') ?? six.find((r) => norm(r.skillName) === n);
  for (const { core, targets: ts } of cores) {
    const nc = norm(core);
    const at = (r: Row) => Math.min(...targets(r.skillName).map((t) => (nc.includes(t) ? nc.indexOf(t) : 999)));
    // 5차: 코어 이름 순서대로(첫 번째가 대표)
    const fifth = fifthOf(job, core).sort((a, b) => at(a) - at(b));
    if (fifth.length > 1) bonds.push({ key: `fifth:${job.key}:${fifth[0].skillID}`, tier: 'fifth', job: job.key, jobName: job.displayName, status: 'inferred', core, members: fifth.map(member) });
    // 6차: 대상 이름 + ' VI'. 5차 강화가 하나뿐인데 대상이 여럿이면(「A/B 강화」 한 스킬) 대표 미정.
    if (!sixthJob) continue;
    // 대상 이름: 원본 5차 강화 이름(게임 표기) 다음에 문서 이름. 코어 이름 순서대로.
    const names = [...new Set([...fifthOf(job, core).flatMap((x) => targets(x.skillName)), ...ts])];
    const order = names.sort((a, b) => (nc.includes(a) ? nc.indexOf(a) : 999) - (nc.includes(b) ? nc.indexOf(b) : 999));
    const vi = [...new Map(order.flatMap((t) => (pick(t + 'VI') ? [pick(t + 'VI')!] : [])).map((r) => [r.skillID, r])).values()];
    if (vi.length > 1)
      bonds.push({ key: `sixth:${job.key}:${vi[0].skillID}`, tier: 'sixth', job: job.key, jobName: job.displayName, status: fifth.length > 1 ? 'inferred' : 'rep_pending', core, members: vi.map(member) });
  }
}

writeFileSync(output, JSON.stringify({ source: `infer-skill-bonds.ts ${VERSION} + fifth/md/enhancement-core.md, DB 전 임시`, bonds, problems }, null, 1) + '\n');
const count = (t: string, s?: string) => bonds.filter((b) => b.tier === t && (!s || b.status === s)).length;
console.log(`5차 ${count('fifth')} · 6차 ${count('sixth')}(대표 미정 ${count('sixth', 'rep_pending')}) · 문제 ${problems.length}`);
for (const p of problems) console.log(' -', p);
process.exit(0);
