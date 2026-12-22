/**
 * 결합(5차 강화 코어·6차 마스터리 코어) 추론 — 분석용, DB에 쓰지 않는다.
 * 근거: 사용자 정리 문서 packages/game-data/skill/src/fifth/md/enhancement-core.md(2026-12-22, 직업마다 코어 6개)
 *       + 1.2.422 ms_skill.json + 직업 DB(읽기).
 * 실행(파이프라인): `pnpm --filter @maple/data-admin run infer:skill-bonds [-- --version 1.2.422 --out <JSON> --report <MD>]`
 *   1) 원본 신호 모으기(skill-signals.ts: invisible·설명·레벨 설명·아이콘) 2) 5차 강화 코어·6차 결합 3) 직업별 코어 목록
 *   4) 6차 스킬 코어 부속 5) 결합 JSON(Electron 임시 데이터)과 검증 보고서(apps/electron/docs/REQUESTS/skill-bonds-report.md) 쓰기
 *   문제가 있으면 종료 코드 1(--allow-problems로 무시).
 * 결과 설명: apps/electron/docs/REQUESTS/skill-bonds.md
 */
import 'dotenv/config';

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fifthAdventurerClassGroupSkillMap, fifthClassGroupSkillMap, fifthClassSkillCoreMap, fifthCommonSkills, fifthLineageBlessingSkillMap, fifthLineageCommonSkillMap } from '@maple/data-skill/fifth';
import { sixthClassMasteryCoreMap } from '@maple/data-skill/sixth';
import { listJobClasses } from '@maple/db/admin';

import { inferParts, inferSixthParts, loadSkillSignals, type SixthPart, type SkillSignal, sixthSkillCoreStart } from './skill-signals';

const arg = (name: string) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const VERSION = arg('version') ?? '1.2.422';
const dataRoot = join(repo, 'data/production', VERSION, 'json');
/** 아이콘 추출본: 이 버전에 없으면 앞 버전(추출이 일부만 된 버전이 있다) */
const ICON_VERSIONS = [VERSION, '1.2.421', '1.2.419'];
const output = resolve(arg('out') ?? join(repo, 'apps/electron/src/main/services/skill-bonds/inferred-bonds.json'));
const reportPath = process.argv.includes('--no-report') ? undefined : resolve(arg('report') ?? join(repo, 'apps/electron/docs/REQUESTS/skill-bonds-report.md'));
const uncertain: string[] = [];

type Row = { skillID: string; jobID: string; skillName: string; invisible: string };
type Enh = Row & { pos: number };
type Job = { key: string; displayName: string; affiliationKey: string | null; classGroupKeys: string[]; advancements: { jobId: string; stage: unknown }[] };
type Member = { skillId: string; skillName: string; jobId: string };
type Bond = { key: string; tier: 'fifth' | 'sixth'; job: string; jobName: string; status: 'inferred' | 'rep_pending' | 'confirmed'; core?: string; members: Member[] };

const skills: Row[] = JSON.parse(readFileSync(join(dataRoot, 'ms_skill.json'), 'utf8'));
const md = readFileSync(join(repo, 'packages/game-data/skill/src/fifth/md/enhancement-core.md'), 'utf8');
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
// 직업마다 5차 강화 코어 6개(원본 강화 skillID, 코어 이름 순). 스킬 목록 5차에 보인다.
const fifthCores: { job: string; core: string; skillIds: string[] }[] = [];
for (const { job, cores } of plan) {
  const sixthJob = job.advancements.find((a) => String(a.stage) === '6')?.jobId;
  const six = skills.filter((r) => String(r.jobID) === String(sixthJob));
  const pick = (n: string) => six.find((r) => norm(r.skillName) === n && String(r.invisible) !== 'True') ?? six.find((r) => norm(r.skillName) === n);
  for (const { core, targets: ts } of cores) {
    const nc = norm(core);
    const at = (r: Row) => Math.min(...targets(r.skillName).map((t) => (nc.includes(t) ? nc.indexOf(t) : 999)));
    // 5차: 코어 이름 순서대로(첫 번째가 대표)
    const fifth = fifthOf(job, core).sort((a, b) => at(a) - at(b));
    fifthCores.push({ job: job.key, core, skillIds: fifth.map((x) => String(x.skillID)) });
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

// ── 직업별 5차 스킬 코어 · 5차 공용 · 6차 강화 코어(@maple/data-skill/fifth의 사용자 정리 목록 → skillID)
type CoreLists = { fifthSkill: string[]; fifthCommon: string[]; sixthEnhance: string[] };
const jobCores: Record<string, CoreLists> = {};
const ids = (jobRe: RegExp, name: string) => skills.filter((r) => jobRe.test(String(r.jobID)) && r.skillName.trim() === name).map((r) => String(r.skillID));
const CORE5 = /^4000[0-5]$/;
for (const job of jobs) {
  if (!job.advancements.some((a) => String(a.stage) === '6')) continue;
  const lists: CoreLists = { fifthSkill: [], fifthCommon: [], sixthEnhance: [] };
  const need = (list: string[], jobRe: RegExp, name: string, what: string) => {
    const found = ids(jobRe, name);
    if (!found.length) problems.push(`${job.displayName} ${what}: ${name} 없음`);
    list.push(...found);
  };
  const map = (fifthClassSkillCoreMap as Record<string, { skills: readonly string[]; internalSkills?: readonly string[]; linkedGroups?: readonly { linkedSkills: readonly string[] }[] }>)[job.key];
  if (!map) problems.push(`${job.displayName}: fifth/skill-core.ts에 직업 없음`);
  else {
    const names = [...new Set([...map.skills, ...(map.linkedGroups ?? []).flatMap((g) => g.linkedSkills)])];
    for (const n of names) need(lists.fifthSkill, CORE5, n, '5차 스킬 코어');
    // 내부 스킬(예: 소드 오브 버닝 소울 - 고정)은 원본 이름이 달라 있으면 넣고 없으면 넘어간다.
    for (const n of map.internalSkills ?? []) lists.fifthSkill.push(...ids(CORE5, n));
    // 6차 강화: 「A/B 강화」의 대상 중 하나가 5차 스킬 코어 이름(앞 [발현]·[처형] 표시는 뗀다).
    const bare = (n: string) => n.replace(/^\[[^\]]+\]\s*/, '').trim();
    for (const n of map.skills) {
      const found = skills.filter((r) => String(r.jobID) === '50000' && / 강화$/.test(r.skillName.trim()) && r.skillName.trim().replace(/ 강화$/, '').split('/').map(bare).includes(bare(n)));
      if (!found.length) problems.push(`${job.displayName} 6차 강화 코어: ${n} 강화 없음`);
      lists.sixthEnhance.push(...found.map((r) => String(r.skillID)));
    }
  }
  const lineage = (job.affiliationKey ?? '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  const common = [
    ...fifthCommonSkills,
    ...((fifthLineageBlessingSkillMap as Record<string, readonly string[]>)[lineage] ?? []),
    ...((fifthLineageCommonSkillMap as Record<string, readonly string[]>)[lineage] ?? []),
    ...job.classGroupKeys.flatMap((k) => [...(lineage === 'adventurer' ? ((fifthAdventurerClassGroupSkillMap as Record<string, readonly string[]>)[k] ?? []) : []), ...((fifthClassGroupSkillMap as Record<string, readonly string[]>)[k] ?? [])]),
  ];
  if (!(lineage in fifthLineageBlessingSkillMap)) problems.push(`${job.displayName}: 소속군 ${lineage}의 5차 축복 없음`);
  for (const n of new Set(common)) need(lists.fifthCommon, CORE5, n, '5차 공용');
  lists.fifthSkill = [...new Set(lists.fifthSkill)];
  lists.fifthCommon = [...new Set(lists.fifthCommon)];
  lists.sixthEnhance = [...new Set(lists.sixthEnhance)];
  jobCores[job.key] = lists;
}

// ── 6차 스킬 코어의 부속(skill-signals.ts의 inferSixthParts)
const { signals } = loadSkillSignals(dataRoot, ICON_VERSIONS.map((v) => join(repo, 'tools/maple-skill-extractor/output/skills', v)));
const signalList = [...signals.values()];
const sixthParts: (SixthPart & { job: string; jobName: string })[] = [];
const sixthTable: { job: string; rows: { signal: SkillSignal; role: string }[] }[] = [];
for (const job of jobs) {
  const sixthJob = String(job.advancements.find((a) => String(a.stage) === '6')?.jobId ?? '');
  if (!sixthJob) continue;
  const { parents, parts } = inferSixthParts(signalList, sixthJob);
  if (parents.length !== 3) problems.push(`${job.displayName} 6차 스킬 코어: ${parents.length}개(${parents.map((p) => p.name).join(', ')})`);
  for (const p of parts) {
    sixthParts.push({ job: job.key, jobName: job.displayName, ...p });
    for (const m of p.members) if (m.note) uncertain.push(`${job.displayName} ${p.parentName} → ${m.skillId} ${m.skillName}: ${m.note}`);
  }
  const role = new Map<string, string>();
  for (const p of parents) role.set(p.skillId, p.invisible ? '코어(올림)' : '코어');
  for (const p of parts) for (const m of p.members) role.set(m.skillId, (m.show ? '부속·보임' : '내부') + ' ← ' + p.parentName);
  const start = sixthSkillCoreStart(sixthJob);
  sixthTable.push({
    job: `${job.displayName} (${sixthJob})`,
    rows: signalList.filter((x) => x.jobId === sixthJob && Number(x.skillId) >= start).sort((x, y) => Number(x.skillId) - Number(y.skillId)).map((signal) => ({ signal, role: role.get(signal.skillId) ?? '' })),
  });
}

// ── 6차 마스터리 코어(사용자 규칙 2026-12-23): 직업마다 정확히 4개. 묶음은 추론하지 않고 사용자 데이터(sixthClassMasteryCoreMap)로만 정한다.
// - 묶음 구성은 invisible False끼리여도 된다(히어로 발할라 VI·인사이징 VI·파이널 어택 VI).
// - 조건부 부속(설명에 나오고 아이콘이 따로 있음, 히어로 파이널 블레이드)은 inferParts('mastery')로 찾는다.
const masteryPending: string[] = [];
type MasteryData = { skills: readonly string[]; linkedGroups?: readonly { source: string; linkedSkills: readonly string[] }[] };
for (const job of jobs) {
  const sixthJob = String(job.advancements.find((a) => String(a.stage) === '6')?.jobId ?? '');
  if (!sixthJob) continue;
  const { parts } = inferParts(signalList, sixthJob, 'mastery');
  for (const p of parts) {
    if (!p.members.some((m) => m.show)) continue;
    sixthParts.push({ job: job.key, jobName: job.displayName, ...p, members: p.members.filter((m) => m.show) });
    for (const m of p.members) if (m.show && m.note) uncertain.push(`${job.displayName} ${p.parentName} → ${m.skillId} ${m.skillName}: ${m.note}`);
  }
  const data = (sixthClassMasteryCoreMap as Record<string, MasteryData>)[job.key];
  const start = sixthSkillCoreStart(sixthJob);
  const visible = signalList.filter((x) => x.jobId === sixthJob && Number(x.skillId) < start && !x.invisible).sort((x, y) => Number(x.skillId) - Number(y.skillId));
  if (!data) {
    masteryPending.push(`${job.displayName}(보이는 스킬 ${new Set(visible.map((x) => x.name)).size}개)`);
    continue;
  }
  const byName = (n: string) => visible.find((x) => x.name === n);
  const unit = new Map(visible.map((x) => [x.name, x.name]));
  for (const g of data.linkedGroups ?? []) {
    const names = [g.source, ...g.linkedSkills.filter((n) => n !== g.source)];
    const members = names.map(byName);
    const missing = names.filter((_, i) => !members[i]);
    if (missing.length) problems.push(`${job.displayName} 마스터리 묶음 「${g.source}」: 보이는 스킬에 없음 ${missing.join(', ')}`);
    const found = members.filter((m): m is SkillSignal => !!m);
    for (const m of found) unit.set(m.name, g.source);
    if (found.length < 2) continue;
    // 사용자 데이터가 이 직업의 자동 6차 결합(5차 강화 문서 기반)과 겹치면 사용자 데이터를 쓴다.
    const ids = new Set(found.map((m) => m.skillId));
    for (let i = bonds.length - 1; i >= 0; i--) if (bonds[i].tier === 'sixth' && bonds[i].job === job.key && bonds[i].members.some((m) => ids.has(m.skillId))) bonds.splice(i, 1);
    bonds.push({ key: `sixth:${job.key}:${found[0].skillId}`, tier: 'sixth', job: job.key, jobName: job.displayName, status: 'confirmed', core: '마스터리 · ' + g.source, members: found.map((m) => ({ skillId: m.skillId, skillName: m.name, jobId: sixthJob })) });
  }
  const units = new Set(unit.values());
  if (units.size !== 4) problems.push(`${job.displayName} 6차 마스터리 코어: ${units.size}개(${[...units].join(', ')}), 4개여야 한다`);
}
if (masteryPending.length) uncertain.push(`6차 마스터리 코어 묶음 미입력 ${masteryPending.length}개 직업(sixth/mastery-core.ts): ${masteryPending.join(', ')}`);

writeFileSync(output, JSON.stringify({ source: `infer-skill-bonds.ts ${VERSION} + fifth/md/enhancement-core.md, DB 전 임시`, bonds, fifthCores, jobCores, sixthParts, problems, uncertain }, null, 1) + '\n');

// ── 검증 보고서(사람이 읽는 판단 근거). 버전이 바뀌면 다시 만들어 비교한다.
const yn = (v: boolean) => (v ? 'O' : '·');
const report = [
  `# 스킬 결합·코어 추론 보고서 (${VERSION})`,
  '',
  `> 자동 생성: \`pnpm --filter @maple/data-admin run infer:skill-bonds\`. 직접 고치지 않는다. 규칙: [skill-bonds](./skill-bonds.md), \`data-admin/src/skill-signals.ts\`.`,
  '',
  `- 5차 결합 ${bonds.filter((b) => b.tier === 'fifth').length} · 6차 결합 ${bonds.filter((b) => b.tier === 'sixth').length} · 6차 부속 묶음 ${sixthParts.filter((p) => p.members.some((m) => m.show)).length}`,
  '',
  `## 문제 (${problems.length})`,
  '',
  ...(problems.length ? problems.map((p) => '- ' + p) : ['- 없음']),
  '',
  `## 확인 필요 (${uncertain.length})`,
  '',
  ...(uncertain.length ? uncertain.map((p) => '- ' + p) : ['- 없음']),
  '',
  '## 6차 스킬 코어 신호',
  '',
  '열: invisible(i) · 설명(ms_skillH) · 레벨 설명 · 아이콘 해시 앞 6자리 · 판정',
  '',
  ...sixthTable.flatMap(({ job, rows }) => [
    `### ${job}`,
    '',
    '| skillID | 이름 | i | 설명 | 레벨 설명 | 아이콘 | 판정 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(({ signal: x, role }) => `| ${x.skillId} | ${x.name.replace(/\|/g, '\\|')} | ${yn(x.invisible)} | ${yn(x.hasHelp)} | ${yn(x.hasLevelDesc)} | ${x.icon.slice(0, 6) || '없음'} | ${role} |`),
    '',
  ]),
].join('\n');
if (reportPath) writeFileSync(reportPath, report);
const count = (t: string, s?: string) => bonds.filter((b) => b.tier === t && (!s || b.status === s)).length;
console.log(`5차 ${count('fifth')} · 6차 ${count('sixth')}(대표 미정 ${count('sixth', 'rep_pending')}) · 문제 ${problems.length} · 확인 필요 ${uncertain.length}`);
console.log(`결합 JSON: ${output}${reportPath ? `\n보고서: ${reportPath}` : ''}`);
for (const p of problems) console.log(' -', p);
process.exit(problems.length && !process.argv.includes('--allow-problems') ? 1 : 0);
