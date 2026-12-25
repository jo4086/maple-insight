/**
 * 결합(5차 강화 코어·6차 마스터리 코어) 추론 — 분석용, DB에 쓰지 않는다.
 * 근거: 사용자 정리 문서 packages/game-data/skill/src/fifth/md/enhancement-core.md(2026-12-22, 직업마다 코어 6개)
 *       + 1.2.422 ms_skill.json + 직업 DB(읽기).
 * 실행(파이프라인): `pnpm --filter @maple/data-admin run infer:skill-bonds`(1.2.419 · 1.2.421 · 1.2.422 모두, 보고서는 1.2.422)
 *   한 버전만: `pnpm --filter @maple/data-admin exec tsx src/infer-skill-bonds.ts --version 1.2.422 [--out <JSON> --report <MD> --no-report]`
 *   1) 원본 신호 모으기(skill-signals.ts: invisible·설명·레벨 설명·아이콘) 2) 5차 강화 코어·6차 결합 3) 직업별 코어 목록
 *   4) 6차 스킬 코어 부속 5) 결합 JSON(Electron 임시 데이터)과 검증 보고서(apps/electron/docs/REQUESTS/skill-bonds-report.md) 쓰기
 *   문제가 있으면 종료 코드 1(--allow-problems로 무시).
 * 결과 설명: apps/electron/docs/REQUESTS/skill-bonds.md
 */
import 'dotenv/config';

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  fifthAdventurerClassGroupSkillMap,
  fifthClassGroupSkillMap,
  fifthClassSkillCoreMap,
  fifthCommonSkills,
  fifthLineageBlessingSkillMap,
  fifthLineageCommonSkillMap,
  fifthRetiredSkills,
} from '@maple/data-skill/fifth';
import { toggleSkills } from '@maple/data-skill/rule';
import { listJobClasses, listSkillBonds } from '@maple/db/admin';

import {
  iconOrder,
  type MasteryResult,
  parseMasteryDoc,
  parseMasteryIcons,
  parseSkillCoreGroups,
  resolveMastery,
  sameSkillName,
  sectionApplies,
  compareVersion,
} from './mastery-doc';
import { inferParts, inferSixthParts, isDerivedAttack, loadSkillSignals, sameNameVariants, type SixthPart, type SkillSignal, sixthSkillCoreStart } from './skill-signals';

const arg = (name: string) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const VERSION = arg('version') ?? '1.2.422';
const dataRoot = join(repo, 'data/production', VERSION, 'json');
/** 아이콘 추출본: 이 버전에 없으면 앞 버전(추출이 일부만 된 버전이 있다) */
const ICON_VERSIONS = [VERSION, '1.2.421', '1.2.419'];
// 버전마다 결합이 다를 수 있다(메카닉 1.2.422 리마스터): 버전별 JSON. 앱은 고른 버전(없으면 가까운 버전)을 읽는다.
const output = resolve(arg('out') ?? join(repo, 'apps/electron/src/main/services/skill-bonds/versions', VERSION + '.json'));
const reportPath = process.argv.includes('--no-report') ? undefined : resolve(arg('report') ?? join(repo, 'apps/electron/docs/REQUESTS/skill-bonds-report.md'));
const uncertain: string[] = [];

type Row = { skillID: string; jobID: string; skillName: string; invisible: string };
type Enh = Row & { pos: number };
type Job = { key: string; displayName: string; affiliationKey: string | null; classGroupKeys: string[]; advancements: { jobId: string; stage: unknown }[] };
type Member = { skillId: string; skillName: string; jobId: string };
type Bond = {
  key: string;
  tier: 'fifth' | 'sixth';
  job: string;
  jobName: string;
  status: 'inferred' | 'rep_pending' | 'confirmed';
  core?: string;
  icons?: string[];
  members: Member[];
};

const skills: Row[] = JSON.parse(readFileSync(join(dataRoot, 'ms_skill.json'), 'utf8'));
const md = readFileSync(join(repo, 'packages/game-data/skill/src/fifth/md/enhancement-core.md'), 'utf8');
const jobs = (await listJobClasses()) as unknown as Job[];
const problems: string[] = [];
// 직업별 5차 스킬 코어 = fifth/skill-core.ts 목록 + DB 배정(REQ004 4단계, 2026-12-25). 화면(코어 점검 > 미배정 후보)에서 더한 것이
// 다음 추론에 들어간다(레테). DB는 보이는 스킬만 저장하므로(invisible 전용 코어: 스트라이커 뇌신창격) 정의 파일을 대신하지 않고 더한다.
const db = await listSkillBonds({ version: VERSION });
const dbFifthCores = new Map<string, { skillId: string; skillName: string }[]>();
for (const c of [...db.fifthCores].sort((a, b) => a.position - b.position)) {
  const list = dbFifthCores.get(c.jobClassKey) ?? [];
  list.push({ skillId: c.skillId, skillName: c.skillName });
  dbFifthCores.set(c.jobClassKey, list);
}
// 5차 스킬 코어 묶음(일리움 크리스탈 이그니션 ← 리액션:스펙트럼)의 딸린 스킬: 6차 강화 대상이 아니다.
const dbLinkedFifth = new Set(db.bonds.filter((b) => b.kind === 'fifth_skill').flatMap((b) => b.members.slice(1).map((m) => m.skillId)));

// ── 문서 읽기: `## 직업` 아래 표 `| 코어 | 차수 | 스킬 | …`. [n]은 각주 표시라 지운다.
const clean = (s: string) => s.replace(/\[\d+\]/g, '').trim();
type Core = { core: string; skills: string[] };
const doc: { name: string; cores: Core[]; skip?: boolean }[] = [];
for (const line of md.split('\n')) {
  // 버전이 붙은 절은 그 버전에만 쓴다(「(1.2.422 리마스터 이전)」은 1.2.422 미만, mastery-doc.ts sectionApplies). 안 쓰는 절은 다음 ## 까지 버린다.
  if (line.startsWith('## ')) doc.push({ name: line.slice(3).trim(), cores: [], ...(!sectionApplies(line.slice(3), VERSION) ? { skip: true } : {}) });
  else if (line.startsWith('|') && doc.length && !/^\|\s*:?-/.test(line)) {
    const c = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map(clean);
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
for (const d of doc.filter((x) => !x.skip)) {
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
    if (ts.some((t) => t.includes('탤런트'))) ts = [...ts.filter((t) => !t.includes('탤런트')), ...['I', 'II', 'III', 'IV'].map((x) => norm('탤런트 오브 팬텀시프 ' + x))];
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

const fifthOf = (job: Job, core: string) => [...new Map(reqs.flatMap((r, i) => (r.job === job && r.core === core ? [got.get(i)!] : [])).map((x) => [x.skillID, x])).values()];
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
    // 구성이 하나인 코어도 결합으로 둔다(띠 하나, 사용자 결정 2026-12-23).
    if (fifth.length >= 1)
      bonds.push({ key: `fifth:${job.key}:${fifth[0].skillID}`, tier: 'fifth', job: job.key, jobName: job.displayName, status: 'inferred', core, members: fifth.map(member) });
    // 6차: 대상 이름 + ' VI'. 5차 강화가 하나뿐인데 대상이 여럿이면(「A/B 강화」 한 스킬) 대표 미정.
    if (!sixthJob) continue;
    // 대상 이름: 원본 5차 강화 이름(게임 표기) 다음에 문서 이름. 코어 이름 순서대로.
    const names = [...new Set([...fifthOf(job, core).flatMap((x) => targets(x.skillName)), ...ts])];
    const order = names.sort((a, b) => (nc.includes(a) ? nc.indexOf(a) : 999) - (nc.includes(b) ? nc.indexOf(b) : 999));
    const vi = [...new Map(order.flatMap((t) => (pick(t + 'VI') ? [pick(t + 'VI')!] : [])).map((r) => [r.skillID, r])).values()];
    if (vi.length > 1)
      bonds.push({
        key: `sixth:${job.key}:${vi[0].skillID}`,
        tier: 'sixth',
        job: job.key,
        jobName: job.displayName,
        status: fifth.length > 1 ? 'inferred' : 'rep_pending',
        core,
        members: vi.map(member),
      });
  }
}

// ── 직업별 5차 스킬 코어 · 5차 공용 · 6차 강화 코어(@maple/data-skill/fifth의 사용자 정리 목록 → skillID)
type CoreLists = { fifthSkill: string[]; fifthCommon: string[]; sixthEnhance: string[]; sixthSkillExtra?: string[] };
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
  const map0 = (
    fifthClassSkillCoreMap as Record<
      string,
      {
        skills: readonly string[];
        internalSkills?: readonly string[];
        linkedGroups?: readonly { source: string; linkedSkills: readonly string[] }[];
        since?: readonly { version: string; skills: readonly string[] }[];
      }
    >
  )[job.key];
  // 버전마다 바뀐 목록(since: 메카닉 1.2.422 리마스터): 이 버전 이하에서 가장 늦은 것을 쓴다.
  const versioned = map0?.since
    ?.filter((x) => compareVersion(x.version, VERSION) <= 0)
    .sort((a, b) => compareVersion(a.version, b.version))
    .pop();
  const map = map0 && versioned ? { ...map0, skills: versioned.skills } : map0;
  const assigned = dbFifthCores.get(job.key) ?? [];
  if (!map && !assigned.length) problems.push(`${job.displayName}: 5차 스킬 코어 배정 없음(fifth/skill-core.ts · DB)`);
  const fileNames = [...new Set([...(map?.skills ?? []), ...(map?.linkedGroups ?? []).flatMap((g) => g.linkedSkills)])];
  // DB에만 있는 배정(같은 이름 invisible 사본도 ids로 함께 잡힌다)
  const added = assigned.filter((c) => !fileNames.includes(c.skillName));
  const coreNames = [...fileNames, ...added.map((c) => c.skillName)];
  // 6차 강화 대상: 정의 파일의 코어 + DB에만 있는 코어 중 묶음 딸린 스킬 · 스킬 전환 트리거(살생유택)를 뺀 것
  const triggers = new Set(toggleSkills.map((t) => t.trigger));
  const enhanceNames = [...(map?.skills ?? []), ...added.filter((c) => !dbLinkedFifth.has(c.skillId) && !triggers.has(c.skillName)).map((c) => c.skillName)];
  for (const n of coreNames) need(lists.fifthSkill, CORE5, n, '5차 스킬 코어');
  {
    // 함께 배우는 스킬 묶음(linkedGroups: 일리움 크리스탈 이그니션 ← 리액션:스펙트럼): 목록에서 한 묶음으로 접는다. 대표는 source.
    for (const group of map?.linkedGroups ?? []) {
      const found = [group.source, ...group.linkedSkills]
        .map((n) => skills.filter((r) => CORE5.test(String(r.jobID)) && r.skillName.trim() === n))
        .filter((rows) => rows.length)
        .map((rows) => rows.find((r) => r.invisible !== 'True') ?? rows[0]);
      if (found.length > 1)
        bonds.push({
          key: `fifth-core:${job.key}:${found[0].skillID}`,
          tier: 'fifth',
          job: job.key,
          jobName: job.displayName,
          status: 'confirmed',
          core: '스킬 코어 · ' + found.map((r) => r.skillName.trim()).join('/'),
          members: found.map((r) => ({ skillId: String(r.skillID), skillName: r.skillName.trim(), jobId: String(r.jobID) })),
        });
    }
    // 내부 스킬(예: 소드 오브 버닝 소울 - 고정)은 원본 이름이 달라 있으면 넣고 없으면 넘어간다.
    for (const n of map?.internalSkills ?? []) lists.fifthSkill.push(...ids(CORE5, n));
    // 6차 강화: 「A/B 강화」의 대상 중 하나가 5차 스킬 코어 이름(앞 [발현]·[처형] 표시는 뗀다).
    const bare = (n: string) => n.replace(/^\[[^\]]+\]\s*/, '').trim();
    for (const n of enhanceNames) {
      const found = skills.filter(
        (r) =>
          String(r.jobID) === '50000' &&
          / 강화$/.test(r.skillName.trim()) &&
          // 이름 자체에 「/」가 있는 스킬(레테 인보크/오버로드 : 아즈라스)은 통째로도 맞춘다.
          (bare(r.skillName.trim().replace(/ 강화$/, '')) === bare(n) ||
            r.skillName
              .trim()
              .replace(/ 강화$/, '')
              .split('/')
              .map(bare)
              .includes(bare(n))),
      );
      if (!found.length) problems.push(`${job.displayName} 6차 강화 코어: ${n} 강화 없음`);
      lists.sixthEnhance.push(...found.map((r) => String(r.skillID)));
    }
  }
  const lineage = (job.affiliationKey ?? '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  const common = [
    ...fifthCommonSkills,
    ...((fifthLineageBlessingSkillMap as Record<string, readonly string[]>)[lineage] ?? []),
    ...((fifthLineageCommonSkillMap as Record<string, readonly string[]>)[lineage] ?? []),
    ...job.classGroupKeys.flatMap((k) => [
      ...(lineage === 'adventurer' ? ((fifthAdventurerClassGroupSkillMap as Record<string, readonly string[]>)[k] ?? []) : []),
      ...((fifthClassGroupSkillMap as Record<string, readonly string[]>)[k] ?? []),
    ]),
  ];
  if (!(lineage in fifthLineageBlessingSkillMap)) problems.push(`${job.displayName}: 소속군 ${lineage}의 5차 축복 없음`);
  for (const n of new Set(common)) need(lists.fifthCommon, CORE5, n, '5차 공용');
  lists.fifthSkill = [...new Set(lists.fifthSkill)];
  lists.fifthCommon = [...new Set(lists.fifthCommon)];
  lists.sixthEnhance = [...new Set(lists.sixthEnhance)];
  jobCores[job.key] = lists;
}

// ── 6차 마스터리 코어: 사용자 문서 sixth/md/mastery-core.md(mastery-doc.ts). 직업마다 정확히 4개.
const { signals } = loadSkillSignals(
  dataRoot,
  ICON_VERSIONS.map((v) => join(repo, 'tools/maple-skill-extractor/output/skills', v)),
);
// 더미(설명이 빈 같은 이름 행)는 결합 · 부속 후보에서 뺀다(쉐도우 배트 VI 14141006 · 14141007).
const signalList = [...signals.values()].filter((x) => !x.dummy);
const dummies = [...signals.values()].filter((x) => x.dummy).map((x) => x.skillId);
const masteryDoc = parseMasteryDoc(readFileSync(join(repo, 'packages/game-data/skill/src/sixth/md/mastery-core.md'), 'utf8'), VERSION);
const skillCoreGroups = parseSkillCoreGroups(readFileSync(join(repo, 'packages/game-data/skill/src/sixth/md/skill-core.md'), 'utf8'));
const masteryIcons = parseMasteryIcons(readFileSync(join(repo, 'packages/game-data/skill/src/sixth/md/mastery-icon.md'), 'utf8'));
const mastery = new Map<string, MasteryResult>();
const masteryPending: string[] = [];
for (const job of jobs) {
  const sixthJob = String(job.advancements.find((a) => String(a.stage) === '6')?.jobId ?? '');
  if (!sixthJob) continue;
  const docJob = masteryDoc.find((d) => jobOf(d.name)?.key === job.key);
  if (!docJob) {
    masteryPending.push(job.displayName);
    continue;
  }
  const result = resolveMastery(docJob, signalList, sixthJob);
  problems.push(...result.problems.map((x) => x.replace(docJob.name, job.displayName)));
  uncertain.push(...result.guessed.map((x) => x.replace(docJob.name, job.displayName)));
  mastery.set(job.key, result);
  (jobCores[job.key] ??= { fifthSkill: [], fifthCommon: [], sixthEnhance: [] }).sixthSkillExtra = result.skillCoreExtras.map((x) => x.skillId);
}
for (const d of masteryDoc) if (!jobOf(d.name)) problems.push(`마스터리 문서 「${d.name}」: 직업 DB에 없는 이름`);
if (masteryPending.length) problems.push(`6차 마스터리 문서에 없는 직업: ${masteryPending.join(', ')}`);

// ── 6차 스킬 코어(skillID ≥ <jobID>1500, 예외는 마스터리 문서에 없는 보이는 스킬)와 부속
const sixthParts: (SixthPart & { job: string; jobName: string })[] = [];
const sixthTable: { job: string; rows: { signal: SkillSignal; role: string }[] }[] = [];
const masteryTable: string[] = [];
for (const job of jobs) {
  const sixthJob = String(job.advancements.find((a) => String(a.stage) === '6')?.jobId ?? '');
  if (!sixthJob) continue;
  const m = mastery.get(job.key);
  const extras = m?.skillCoreExtras ?? [];
  const { parents, parts } = inferSixthParts(signalList, sixthJob, extras);
  // 스킬 코어 묶음(skill-core.md): 묶인 스킬은 한 묶음으로 센다. 직업마다 묶음 3개.
  const groups = ([...skillCoreGroups].find(([name]) => jobOf(name)?.key === job.key)?.[1] ?? []).map((names) => names.map((n) => parents.find((p) => sameSkillName(p.name, n))));
  for (const [i, group] of groups.entries()) {
    const found = group.filter((x): x is SkillSignal => !!x);
    if (found.length !== group.length) problems.push(`${job.displayName} 스킬 코어 묶음 ${i + 1}: 스킬 코어에 없는 이름이 있다`);
    if (found.length > 1)
      bonds.push({
        key: `sixth:${job.key}:${found[0].skillId}`,
        tier: 'sixth',
        job: job.key,
        jobName: job.displayName,
        status: 'confirmed',
        core: '스킬 코어 · ' + found.map((x) => x.name).join('/'),
        members: found.map((x) => ({ skillId: x.skillId, skillName: x.name, jobId: sixthJob })),
      });
  }
  const groupCount = parents.length - groups.reduce((n, g) => n + Math.max(0, g.filter(Boolean).length - 1), 0);
  if (groupCount !== 3) problems.push(`${job.displayName} 6차 스킬 코어: 묶음 ${groupCount}개(${parents.map((p) => p.name).join(', ')})`);
  for (const p of parts) {
    sixthParts.push({ job: job.key, jobName: job.displayName, ...p });
    for (const x of p.members) if (x.note) uncertain.push(`${job.displayName} ${p.parentName} → ${x.skillId} ${x.skillName}: ${x.note}`);
  }
  const role = new Map<string, string>();
  for (const p of parents) role.set(p.skillId, extras.includes(p) ? '코어(1500 아래 예외)' : p.invisible ? '코어(올림)' : '코어');
  for (const p of parts) for (const x of p.members) role.set(x.skillId, (x.show ? '부속·보임' : '내부') + ' ← ' + p.parentName);
  const start = sixthSkillCoreStart(sixthJob);
  sixthTable.push({
    job: `${job.displayName} (${sixthJob})`,
    rows: [
      ...extras.map((signal) => ({ signal, role: role.get(signal.skillId) ?? '' })),
      ...signalList
        .filter((x) => x.jobId === sixthJob && Number(x.skillId) >= start)
        .sort((x, y) => Number(x.skillId) - Number(y.skillId))
        .map((signal) => ({ signal, role: role.get(signal.skillId) ?? '' })),
    ],
  });

  // 마스터리: 문서 결합(확정)이 이 직업의 자동 6차 결합(5차 강화 문서 기반)을 대신한다.
  if (!m) continue;
  for (let i = bonds.length - 1; i >= 0; i--) if (bonds[i].tier === 'sixth' && bonds[i].job === job.key && !bonds[i].core?.startsWith('스킬 코어')) bonds.splice(i, 1);
  const taken = new Set<string>();
  for (const core of m.cores) {
    core.members.forEach((x) => taken.add(x.skillId));
    core.parts.forEach((x) => taken.add(x.part.skillId));
    if (core.members.length >= 1)
      bonds.push({
        key: `sixth:${job.key}:${core.members[0].skillId}`,
        tier: 'sixth',
        job: job.key,
        jobName: job.displayName,
        status: 'confirmed',
        core: '마스터리 · ' + core.title,
        icons: iconOrder(core, [...masteryIcons].find(([name]) => jobOf(name)?.key === job.key)?.[1]),
        members: core.members.map((x) => ({ skillId: x.skillId, skillName: x.name, jobId: sixthJob })),
      });
    const byParent = new Map<string, SkillSignal[]>();
    for (const { parent, part } of core.parts) byParent.set(parent.skillId, [...(byParent.get(parent.skillId) ?? []), part]);
    for (const [parent, list] of byParent) {
      const ps = signals.get(parent)!;
      // 문서(mastery-core.md)가 정한 부속: DB seed는 이것만 넣는다(나머지 부속은 원본에서 다시 계산).
      sixthParts.push({
        job: job.key,
        jobName: job.displayName,
        parent,
        parentName: ps.name,
        source: 'doc',
        members: list.map((x) => ({ skillId: x.skillId, skillName: x.name, show: true })),
      });
    }
    masteryTable.push(
      `| ${job.displayName} | ${core.title.replace(/\|/g, '\\|')} | ${core.members.map((x) => x.name).join(' · ')} | ${core.parts.map((x) => `${x.part.name}(← ${x.parent.name})`).join(' · ')} |`,
    );
  }
  if (extras.length) masteryTable.push(`| ${job.displayName} | (스킬 코어 예외) | ${extras.map((x) => `${x.name} ${x.skillId}`).join(' · ')} | |`);
  // 문서에 없는 조건부 부속(히어로 파이널 블레이드): 설명에 나오고 아이콘이 따로 있음
  // invisible 구성(제논 퍼지롭 매스커레이드 VI : 폭격)도 제 부속의 부모가 될 수 있다.
  const hiddenMembers = m.cores.flatMap((c) => c.members.filter((x) => x.invisible));
  for (const p of inferParts(signalList, sixthJob, 'mastery', hiddenMembers).parts) {
    const members = p.members.filter((x) => x.show && !taken.has(x.skillId));
    if (!members.length) continue;
    sixthParts.push({ job: job.key, jobName: job.displayName, ...p, members });
    for (const x of members) if (x.note) uncertain.push(`${job.displayName} ${p.parentName} → ${x.skillId} ${x.skillName}: ${x.note}`);
  }
}

// 스킬 사이 관계(사용자 2026-12-24 규칙): 부속(형태 · 펼치기)과 따로 둔다. 앱은 짝 스킬 바로 아래에 붙여 나열하고 표시만 단다.
// - level: 스킬 레벨을 공유하는 독립 스킬(호영 X : 허/실, 카인 [발현] X, 렌 순인-발검)
// - trigger: 다른 스킬의 형태를 바꾸는 독립 스킬(살생유택 → 절개)
type SkillLink = { job: string; skillId: string; skillName: string; partnerId: string; partnerName: string; kind: 'level' | 'trigger' };
const links: SkillLink[] = [];

// 스킬 전환 트리거(rule/toggle-skill.ts: 살생유택 → 절개 / 절개 : 멸): 바뀐 형태는 원래 스킬의 부속(문서 부속, DB seed 대상),
// 트리거는 원래 스킬과의 관계(links trigger)로 둔다.
// 부모가 5차 스킬 코어면 트리거 · 형태도 직업 5차 스킬 코어 목록에 넣어 코어 탭에 같이 보인다(seed의 5차 스킬 코어 배정에서는 뺀다).
for (const toggle of toggleSkills) {
  const job = jobs.find((j) => j.key === toggle.job);
  if (!job) {
    problems.push(`스킬 전환 ${toggle.trigger}: 직업 ${toggle.job} 없음`);
    continue;
  }
  const jobIds = new Set(job.advancements.map((a) => String(a.jobId)));
  const pick = (name: string) => {
    const rows = skills.filter((r) => (jobIds.has(String(r.jobID)) || CORE5.test(String(r.jobID))) && r.skillName.trim() === name);
    return rows.find((r) => r.invisible !== 'True') ?? rows[0];
  };
  const parent = pick(toggle.skill);
  const trigger = pick(toggle.trigger);
  const members = toggle.alternates.map(pick).filter((r): r is Row => !!r);
  // 분리 전 버전(1.2.417)에는 트리거 · 바뀐 형태가 없다.
  if (!parent || !trigger || !members.length) continue;
  const parentId = String(parent.skillID);
  const lists = jobCores[job.key];
  if (lists?.fifthSkill.includes(parentId)) for (const r of [trigger, ...members]) if (!lists.fifthSkill.includes(String(r.skillID))) lists.fifthSkill.push(String(r.skillID));
  links.push({ job: job.key, skillId: String(trigger.skillID), skillName: trigger.skillName.trim(), partnerId: parentId, partnerName: parent.skillName.trim(), kind: 'trigger' });
  sixthParts.push({
    job: job.key,
    jobName: job.displayName,
    parent: parentId,
    parentName: parent.skillName.trim(),
    source: 'doc',
    members: members.map((r) => ({ skillId: String(r.skillID), skillName: r.skillName.trim(), show: true })),
  });
}

// 형태 변형(사용자 2026-12-24): 같은 jobID에 보이는 「이름」이 있을 때
// - 「이름(형태)」가 invisible이고 설명이 있으면(패스파인더 콤보 어썰트(디스차지 · 블래스트 · 트랜지션))
// 그 이름의 부속으로 둔다. 직업 전직 jobID만 본다(8000xx 링크 사본 · 5차 묶음 · 6차 결합은 제외).
{
  const taken = new Set([...sixthParts.flatMap((p) => [p.parent, ...p.members.map((m) => m.skillId)]), ...bonds.flatMap((b) => b.members.map((m) => m.skillId))]);
  const helpOf = new Map(
    (JSON.parse(readFileSync(join(dataRoot, 'ms_skillH.json'), 'utf8')) as { skillID: string; desc?: string }[]).map((r) => [String(r.skillID), r.desc ?? '']),
  );
  for (const job of jobs) {
    const jobIds = new Set(job.advancements.map((a) => String(a.jobId)));
    const visible = new Map(skills.filter((r) => jobIds.has(String(r.jobID)) && r.invisible !== 'True').map((r) => [String(r.jobID) + '|' + r.skillName.trim(), r]));
    const byParent = new Map<string, Row[]>();
    for (const r of skills) {
      if (!jobIds.has(String(r.jobID))) continue;
      const form = /^(.+?)\s*\(([^)]+)\)$/.exec(r.skillName.trim());
      const base = form && r.invisible === 'True' && helpOf.get(String(r.skillID))?.trim() ? form[1] : null;
      if (!base) continue;
      const parent = visible.get(String(r.jobID) + '|' + base.trim());
      if (!parent || taken.has(String(r.skillID)) || taken.has(String(parent.skillID))) continue;
      byParent.set(String(parent.skillID), [...(byParent.get(String(parent.skillID)) ?? []), r]);
    }
    for (const [parent, rows] of byParent)
      sixthParts.push({
        job: job.key,
        jobName: job.displayName,
        parent,
        parentName: skills.find((r) => String(r.skillID) === parent)!.skillName.trim(),
        members: rows.map((r) => ({ skillId: String(r.skillID), skillName: r.skillName.trim(), show: true })),
      });
  }
}

// 레벨 공유(links level): 같은 직업의 보이는 스킬 중
// - 설명(ms_skillH desc)이 「#X#와(과) 스킬 레벨을 공유」 · 「#X#의 스킬 레벨을 따라」를 말하면 X와(호영 토파류 : 허/실 ← 토파류 : 지, 렌 순인-발검)
// - 이름이 「[표시] X」이면 X와(카인 [발현] 스캐터링 샷 ← 스캐터링 샷)
{
  const descOf = new Map(
    (JSON.parse(readFileSync(join(dataRoot, 'ms_skillH.json'), 'utf8')) as { skillID: string; desc?: string }[]).map((r) => [String(r.skillID), r.desc ?? '']),
  );
  const seen = new Set(links.map((l) => l.skillId));
  for (const job of jobs) {
    const jobIds = new Set(job.advancements.map((a) => String(a.jobId)));
    const visible = skills.filter((r) => jobIds.has(String(r.jobID)) && r.invisible !== 'True');
    // 같은 jobID를 먼저(6차는 설명이 「#멸화염 : 천#」이라 같은 jobID의 「멸화염 : 천 VI」), 없으면 직업 안에서 찾는다.
    const find = (name: string, jobId: string) =>
      visible.find((r) => String(r.jobID) === jobId && r.skillName.trim() === name) ??
      visible.find((r) => String(r.jobID) === jobId && r.skillName.trim() === name + ' VI') ??
      visible.find((r) => r.skillName.trim() === name);
    for (const r of visible) {
      const id = String(r.skillID);
      if (seen.has(id)) continue;
      const desc = descOf.get(id) ?? '';
      const said = /#c?([^#]+?)#(?:와|과)\s*스킬 레벨을 공유/.exec(desc) ?? /#c?([^#]+?)#의 스킬 레벨을 따라/.exec(desc);
      const marked = /^\[[^\]]+\]\s*(.+)$/.exec(r.skillName.trim());
      const partner = said ? find(said[1].trim(), String(r.jobID)) : marked ? find(marked[1].trim(), String(r.jobID)) : undefined;
      if (!partner || String(partner.skillID) === id) continue;
      links.push({ job: job.key, skillId: id, skillName: r.skillName.trim(), partnerId: String(partner.skillID), partnerName: partner.skillName.trim(), kind: 'level' });
      seen.add(id);
    }
  }
}

// 같은 이름 변형(모든 차수): 6차 부속 추론이 이미 잡은 행은 빼고, 부모 아래 부속(variant)으로 둔다.
{
  const taken = new Set(sixthParts.flatMap((p) => [p.parent, ...p.members.map((m) => m.skillId)]));
  const helpRows = new Map(
    (JSON.parse(readFileSync(join(dataRoot, 'ms_skillH.json'), 'utf8')) as { skillID: string; desc?: string; h?: string }[]).map((r) => [String(r.skillID), r]),
  );
  const jobOfId = new Map<string, Job>();
  for (const job of jobs) for (const a of job.advancements) jobOfId.set(String(a.jobId), job);
  for (const v of sameNameVariants(skills, helpRows, new Set(dummies), taken)) {
    // 5차 공용 jobID(4000x)처럼 직업이 하나로 정해지지 않으면 job은 빈 값(앱은 모든 직업에 적용, 부모가 목록에 있을 때만 쓰인다).
    const job = jobOfId.get(v.jobId) ?? jobOfId.get(v.jobId.replace(/^0+/, ''));
    sixthParts.push({
      job: job?.key ?? '',
      jobName: job?.displayName ?? '',
      parent: String(v.parent.skillID),
      parentName: (v.parent.skillName ?? '').trim(),
      members: v.variants.map((r) => ({ skillId: String(r.skillID), skillName: (r.skillName ?? '').trim(), show: true, variant: true })),
    });
  }
}

// 지속 공격 같은 파생 행은 같은 이름 부속에서 뺀다(skill-signals.ts isDerivedAttack).
for (const p of sixthParts) {
  const parent = signals.get(p.parent);
  p.members = p.members.filter((m) => !(parent && m.skillName.trim() === p.parentName.trim() && isDerivedAttack(parent.help, signals.get(m.skillId)?.help ?? '')));
}
// 설명(desc)은 있는데 h가 빈 부속은 숨긴다(사용자 2026-12-24: 퀴버 카트리지 (마법 화살) · 홀리 어드밴트 : 대천사 등 14개). 문서 부속은 둔다.
{
  // 설명(desc)이 없는 부속(아이콘만 다름 등)은 여기서 숨기지 않는다: 추론 note로 코어 점검 > 확인 필요에 보인다.
  const helpOf = new Map(
    (JSON.parse(readFileSync(join(dataRoot, 'ms_skillH.json'), 'utf8')) as { skillID: string; desc?: string; h?: string }[]).map((r) => [
      String(r.skillID),
      { desc: (r.desc ?? '').trim(), h: (r.h ?? '').trim() },
    ]),
  );
  for (const p of sixthParts) {
    if (p.source === 'doc') continue;
    const empty = p.members.filter((m) => {
      const help = helpOf.get(m.skillId);
      return !!help && !!help.desc && !help.h;
    });
    if (!empty.length) continue;
    dummies.push(...empty.map((m) => m.skillId).filter((id) => !dummies.includes(id)));
    p.members = p.members.filter((m) => !empty.includes(m));
  }
}
for (let i = sixthParts.length - 1; i >= 0; i--) if (!sixthParts[i].members.length) sixthParts.splice(i, 1);

writeFileSync(
  output,
  JSON.stringify(
    {
      source: `infer-skill-bonds.ts ${VERSION} + fifth/md/enhancement-core.md + sixth/md/mastery-core.md, DB 전 임시`,
      bonds,
      fifthCores,
      jobCores,
      sixthParts,
      dummies,
      links,
      // 구버전 5차 스킬(fifth/core.ts fifthRetiredSkills): 미배정 후보에서 뺀다.
      retired: skills.filter((r) => CORE5.test(String(r.jobID)) && (fifthRetiredSkills as readonly string[]).includes(r.skillName.trim())).map((r) => String(r.skillID)),
      problems,
      uncertain,
    },
    null,
    1,
  ) + '\n',
);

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
  '## 6차 마스터리 코어 (문서 → 원본)',
  '',
  '| 직업 | 코어 | 결합 구성(첫째 대표) | 조건부 부속 |',
  '| --- | --- | --- | --- |',
  ...masteryTable,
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
    ...rows.map(
      ({ signal: x, role }) =>
        `| ${x.skillId} | ${x.name.replace(/\|/g, '\\|')} | ${yn(x.invisible)} | ${yn(x.hasHelp)} | ${yn(x.hasLevelDesc)} | ${x.icon.slice(0, 6) || '없음'} | ${role} |`,
    ),
    '',
  ]),
].join('\n');
if (reportPath) writeFileSync(reportPath, report);
const count = (t: string, s?: string) => bonds.filter((b) => b.tier === t && (!s || b.status === s)).length;
console.log(`5차 ${count('fifth')} · 6차 ${count('sixth')}(대표 미정 ${count('sixth', 'rep_pending')}) · 문제 ${problems.length} · 확인 필요 ${uncertain.length}`);
console.log(`결합 JSON: ${output}${reportPath ? `\n보고서: ${reportPath}` : ''}`);
for (const p of problems) console.log(' -', p);
process.exit(problems.length && !process.argv.includes('--allow-problems') ? 1 : 0);
