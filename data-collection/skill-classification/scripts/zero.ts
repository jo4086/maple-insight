/**
 * 0차 스킬 분류 작업용 후보 목록과 보고서를 만든다.
 *
 * 실행 (저장소 루트에서):
 *   pnpm exec tsx data-collection/skill-classification/scripts/zero.ts [version]
 *
 * 읽기: data/production/<version>/json/{ms_skill,ms_job}.json, 현재 주입 규칙 상수, zero/decisions.ts, zero/namu.md
 * 쓰기: zero/candidates.<version>.json, zero/report.<version>.md
 *
 * decisions.ts는 사람이 쓰는 파일이라 이 스크립트는 읽기만 한다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { finalClassJobIdMap } from '../../../packages/generator/src/game-skill/job-id-map';
import { rawCommonZeroSkillNames, rawConditionalZeroSkillInjectionRules, rawZeroSkillInjectionRules } from '../../../packages/game-data/skill/src/rule/injection/skill';
import { matchNamuSkill, parseNamu } from './namu';
import { commonZeroSkillGroups, conditionalSkillEntries, excludedZeroSkillNames, zeroSkillEntries, type ZeroSkillEntry } from '../zero/decisions';

const DEFAULT_VERSION = '1.2.421';
// 1.2.424는 옛 데이터의 이름만 바꾼 테스트용이라 기준으로 쓰지 않는다.
const BLOCKED_VERSIONS = new Set(['1.2.424']);

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workDir = resolve(scriptDir, '..');
const repoRoot = resolve(workDir, '../..');
const zeroDir = join(workDir, 'zero');

type MsSkill = {
  jobID: string;
  skillID: string;
  skillName: string;
  skillDesc: string;
  maxLevel: string;
  invisible: string;
  hyper: string;
  reqSkill: string;
  reqSkillLevel: string;
  reqLevel: string;
};

type MsJob = { jobID: string; jobName: string };

type RuleRef = { key: string; kind: string; matchBy: 'skillID' | 'skillName' };

/** decisions.ts를 풀어서 skillID 단위로 만든 결정 */
type ResolvedDecision = {
  source: string;
  stat: boolean;
  classes: readonly string[] | null;
  note?: string;
};

const version = process.argv[2] ?? DEFAULT_VERSION;
if (BLOCKED_VERSIONS.has(version)) {
  throw new Error(`${version}은 테스트용 데이터라 기준으로 쓸 수 없다. 1.2.417, 1.2.419, 1.2.421 중에서 고른다.`);
}

const jsonDir = join(repoRoot, 'data/production', version, 'json');
if (!existsSync(jsonDir)) {
  throw new Error(`데이터가 없다: ${relative(repoRoot, jsonDir)}`);
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const skills = readJson<MsSkill[]>(join(jsonDir, 'ms_skill.json'));
const jobs = readJson<MsJob[]>(join(jsonDir, 'ms_job.json'));
const jobNameById = new Map(jobs.map((job) => [job.jobID, job.jobName]));
const skillById = new Map(skills.map((skill) => [skill.skillID, skill]));

const skillsByJobId = new Map<string, MsSkill[]>();
for (const skill of skills) {
  skillsByJobId.set(skill.jobID, [...(skillsByJobId.get(skill.jobID) ?? []), skill]);
}

// 0차 jobID와 그 jobID를 쓰는 직업. 생성기는 각 직업 jobID 목록의 첫 번째를 0차로 본다.
const classesByZeroJobId = new Map<string, string[]>();
for (const [className, jobIds] of Object.entries(finalClassJobIdMap)) {
  const zeroJobId = jobIds[0];
  classesByZeroJobId.set(zeroJobId, [...(classesByZeroJobId.get(zeroJobId) ?? []), className]);
}
const zeroJobIds = [...classesByZeroJobId.keys()].sort((a, b) => Number(a) - Number(b));

// ---------- 현재 규칙 ----------

const allRules = [...rawZeroSkillInjectionRules, ...rawConditionalZeroSkillInjectionRules];
const rulesBySkillId = new Map<string, RuleRef[]>();
for (const rule of allRules) {
  for (const skill of rule.skills) {
    rulesBySkillId.set(skill.skillID, [...(rulesBySkillId.get(skill.skillID) ?? []), { key: rule.key, kind: rule.kind, matchBy: 'skillID' }]);
  }
}
const ruleCommonNames = new Set<string>(rawCommonZeroSkillNames);

const getRules = (skill: MsSkill): RuleRef[] => {
  const refs = [...(rulesBySkillId.get(skill.skillID) ?? [])];
  if (ruleCommonNames.has(skill.skillName)) {
    refs.push({ key: 'common-zero', kind: 'commonZero', matchBy: 'skillName' });
  }
  return refs;
};

// ---------- 결정 풀기 ----------

const decisionById = new Map<string, ResolvedDecision>();
const problems: string[] = [];
const multiMatches: string[] = [];

const addDecision = (skillID: string, decision: ResolvedDecision) => {
  const previous = decisionById.get(skillID);
  if (previous) {
    problems.push(`| 중복 결정 | ${skillID} | ${cell(skillById.get(skillID)?.skillName ?? '')} | ${previous.source}, ${decision.source} |`);
    return;
  }
  decisionById.set(skillID, decision);
};

const resolveEntry = (entry: ZeroSkillEntry, source: string) => {
  const sameName = (skillsByJobId.get(entry.jobID) ?? []).filter((skill) => skill.skillName === entry.skillName);
  const label = `${entry.jobID} ${entry.skillName}`;

  if (sameName.length === 0) {
    problems.push(`| 이름 없음 | ${entry.jobID} | ${cell(entry.skillName)} | ${source} |`);
    return;
  }
  if (entry.skillID && !sameName.some((skill) => skill.skillID === entry.skillID)) {
    problems.push(`| skillID 불일치 | ${entry.jobID} | ${cell(entry.skillName)} | ${entry.skillID}는 이 이름이 아님 (${sameName.map((skill) => skill.skillID).join(', ')}) |`);
    return;
  }
  const knownClasses = classesByZeroJobId.get(entry.jobID);
  const unknownClasses = knownClasses ? (entry.classes ?? []).filter((className) => !knownClasses.includes(className)) : [];
  if (unknownClasses.length > 0) {
    problems.push(`| 직업 불일치 | ${entry.jobID} | ${cell(entry.skillName)} | ${unknownClasses.join(', ')}은 이 jobID를 쓰지 않음 |`);
  }

  const picked = entry.skillID ? sameName.filter((skill) => skill.skillID === entry.skillID) : sameName;
  if (!entry.skillID && sameName.length > 1) {
    multiMatches.push(`| ${entry.jobID} | ${cell(entry.skillName)} | ${sameName.map((skill) => skill.skillID).join(', ')} |`);
  }
  for (const skill of picked) {
    addDecision(skill.skillID, { source: `${source}: ${label}`, stat: entry.stat, classes: entry.classes ?? null, note: entry.note });
  }
};

for (const group of commonZeroSkillGroups) {
  const excluded = new Set((group.excludeSkillIDs ?? []).map((item) => item.skillID));
  for (const name of group.skillNames) {
    const found = zeroJobIds.flatMap((jobID) => (skillsByJobId.get(jobID) ?? []).filter((skill) => skill.skillName === name));
    if (found.length === 0) problems.push(`| 이름 없음 | - | ${cell(name)} | ${group.key} |`);
    for (const skill of found) {
      if (!excluded.has(skill.skillID)) addDecision(skill.skillID, { source: group.key, stat: group.stat, classes: null, note: group.note });
    }
  }
  for (const item of group.excludeSkillIDs ?? []) {
    if (!skillById.has(item.skillID)) problems.push(`| 제외 skillID 없음 | - | ${item.skillID} | ${group.key} |`);
  }
}

for (const entry of zeroSkillEntries) {
  if (!classesByZeroJobId.has(entry.jobID)) problems.push(`| 0차 jobID 아님 | ${entry.jobID} | ${cell(entry.skillName)} | zeroSkillEntries |`);
  resolveEntry(entry, 'entry');
}
for (const entry of conditionalSkillEntries) {
  resolveEntry(entry, `conditional(${entry.condition})`);
}

const excludedNames = new Map(excludedZeroSkillNames.flatMap((item) => item.skillNames.map((name) => [name, item.reason] as const)));
for (const name of excludedNames.keys()) {
  if (!zeroJobIds.some((jobID) => (skillsByJobId.get(jobID) ?? []).some((skill) => skill.skillName === name))) {
    problems.push(`| 이름 없음 | - | ${cell(name)} | excludedZeroSkillNames |`);
  }
}

// ---------- 나무위키 0차 목록 ----------

type NamuRef = { classes: string[]; link: boolean; rawName: string };
const namuPath = join(zeroDir, 'namu.md');
const namu = existsSync(namuPath) ? parseNamu(namuPath, new Set(Object.keys(finalClassJobIdMap))) : null;
const namuById = new Map<string, NamuRef>();
const namuUnmatched: string[] = [];
const namuMulti: string[] = [];
for (const item of namu?.skills ?? []) {
  const matchedIds = new Set<string>();
  const missingClasses: string[] = [];
  for (const className of item.classes) {
    const zeroJobId = finalClassJobIdMap[className as keyof typeof finalClassJobIdMap][0];
    const matched = matchNamuSkill(item.name, className, skillsByJobId.get(zeroJobId) ?? []);
    if (matched.length === 0) missingClasses.push(className);
    for (const skill of matched) {
      matchedIds.add(skill.skillID);
      const ref = namuById.get(skill.skillID) ?? { classes: [], link: item.link, rawName: item.rawName };
      if (!ref.classes.includes(className)) ref.classes.push(className);
      namuById.set(skill.skillID, ref);
    }
  }
  const where = `${item.line} | ${cell(item.heading)} | ${cell(item.rawName)}`;
  if (item.classes.length === 0) namuUnmatched.push(`| ${where} | 프로젝트 직업 목록에 없는 제목 |`);
  else if (matchedIds.size === 0) namuUnmatched.push(`| ${where} | 0차 jobID에서 이름을 찾지 못함 |`);
  else if (missingClasses.length > 0) namuUnmatched.push(`| ${where} | 일부 직업에서 못 찾음: ${cell(missingClasses.join(', '))} |`);
  if (matchedIds.size > 1 && !item.link) namuMulti.push(`| ${where} | ${[...matchedIds].join(', ')} |`);
}

// ---------- 보임/숨김 ----------
// 보임: 나무위키 0차 목록에 있거나 decisions.ts에 포함된 스킬
// 숨김: 그 밖의 모든 0차 스킬(이벤트·탑승·시스템 더미), 그리고 decisions.ts가 같은 이름 중 하나만 고른 경우 나머지

const hiddenByDecision = new Map<string, string>();
for (const entry of [...zeroSkillEntries, ...conditionalSkillEntries]) {
  if (!entry.skillID) continue;
  for (const skill of skillsByJobId.get(entry.jobID) ?? []) {
    if (skill.skillName === entry.skillName && skill.skillID !== entry.skillID) {
      hiddenByDecision.set(skill.skillID, `같은 이름 중 ${entry.skillID}만 쓴다`);
    }
  }
}
for (const group of commonZeroSkillGroups) {
  for (const item of group.excludeSkillIDs ?? []) hiddenByDecision.set(item.skillID, item.reason);
}

const getVisibility = (skillID: string): { visible: boolean; reason: string } => {
  const hiddenReason = hiddenByDecision.get(skillID);
  if (hiddenReason) return { visible: false, reason: hiddenReason };
  if (decisionById.has(skillID)) return { visible: true, reason: 'decisions' };
  if (namuById.has(skillID)) return { visible: true, reason: 'namu' };
  return { visible: false, reason: namu ? '나무위키 0차 목록에 없음' : 'namu.md 없음' };
};

// ---------- candidates ----------

const groups = zeroJobIds.map((jobID) => {
  const jobSkills = skillsByJobId.get(jobID) ?? [];
  return {
    jobID,
    jobName: jobNameById.get(jobID) ?? null,
    classes: classesByZeroJobId.get(jobID) ?? [],
    skillCount: jobSkills.length,
    includedCount: jobSkills.filter((skill) => getRules(skill).length > 0).length,
    visibleCount: jobSkills.filter((skill) => getVisibility(skill.skillID).visible).length,
    decidedCount: jobSkills.filter((skill) => decisionById.has(skill.skillID)).length,
    skills: jobSkills.map((skill) => {
      const decision = decisionById.get(skill.skillID);
      return {
        skillID: skill.skillID,
        skillName: skill.skillName,
        maxLevel: Number(skill.maxLevel),
        invisible: skill.invisible === 'True',
        hyper: Number(skill.hyper),
        reqLevel: Number(skill.reqLevel),
        reqSkill: skill.reqSkill || null,
        rules: getRules(skill),
        namu: namuById.get(skill.skillID) ?? null,
        visibility: getVisibility(skill.skillID),
        decision: decision
          ? { include: true, stat: decision.stat, ...(decision.classes ? { classes: decision.classes } : {}) }
          : excludedNames.has(skill.skillName)
            ? { include: false, reason: excludedNames.get(skill.skillName) }
            : null,
        skillDesc: skill.skillDesc,
      };
    }),
  };
});

const candidates = {
  version,
  source: relative(repoRoot, jsonDir),
  generatedBy: relative(repoRoot, fileURLToPath(import.meta.url)),
  note: '스크립트가 만드는 파일. 직접 고치지 말고 다시 생성한다. rules는 현재 규칙, decision은 decisions.ts 결과, visibility는 Electron 표시 여부다(나무위키 0차 목록 또는 decisions.ts에 있으면 보임). decision이 null이면 아직 검토하지 않아 제외된 스킬이다.',
  zeroJobCount: groups.length,
  skillCount: groups.reduce((sum, group) => sum + group.skillCount, 0),
  includedCount: groups.reduce((sum, group) => sum + group.includedCount, 0),
  decidedCount: groups.reduce((sum, group) => sum + group.decidedCount, 0),
  visibleCount: groups.reduce((sum, group) => sum + group.visibleCount, 0),
  groups,
};

const candidatesPath = join(zeroDir, `candidates.${version}.json`);
writeFileSync(candidatesPath, `${JSON.stringify(candidates, null, 2)}\n`);

// ---------- 보고서 ----------

function cell(value: string) {
  return value.replace(/\|/g, '\\|');
}

const lines: string[] = [];
const push = (...items: string[]) => lines.push(...items);
const table = (header: string, rows: string[]) => {
  const columns = header.split('|').length - 2;
  push(...(rows.length > 0 ? [header, `|${'---|'.repeat(columns)}`, ...rows] : ['없음']), '');
};

push(`# 0차 스킬 분류 보고서 (${version})`, '');
push('스크립트가 만드는 파일이다. 직접 고치지 말고 다시 생성한다.', '');
push(`- 원본: \`${candidates.source}\``);
push(`- 0차 jobID ${candidates.zeroJobCount}개, 스킬 ${candidates.skillCount}개`);
push(`- Electron 보임: ${candidates.visibleCount}개, 숨김: ${candidates.skillCount - candidates.visibleCount}개`);
push(`- 현재 규칙에 포함: ${candidates.includedCount}개`);
push(`- decisions.ts에 포함: ${candidates.decidedCount}개 (stat ${[...decisionById.values()].filter((item) => item.stat).length}개, 조건부 포함)`, '');

push('## decisions.ts 문제', '');
table('| 종류 | jobID | 스킬 | 내용 |', problems);

push('## 같은 이름이 여러 개라 모두 포함된 것', '');
push('하나만 쓰려면 decisions.ts에 skillID를 적는다.', '');
table('| jobID | skillName | skillID |', multiMatches);

push('## 0차 jobID별 현황', '');
table(
  '| jobID | jobName | 직업 | 스킬 | 보임 | 숨김 | 현재 규칙 | 결정 포함 | stat |',
  groups.map((group) => {
    const stat = group.skills.filter((skill) => skill.decision && 'stat' in skill.decision && skill.decision.stat).length;
    return `| ${group.jobID} | ${cell(group.jobName ?? '-')} | ${cell(group.classes.join(', '))} | ${group.skillCount} | ${group.visibleCount} | ${group.skillCount - group.visibleCount} | ${group.includedCount} | ${group.decidedCount} | ${stat} |`;
  }),
);

const zeroSkillIds = new Set(groups.flatMap((group) => group.skills.map((skill) => skill.skillID)));
const ruleSkillIds = new Set([
  ...rulesBySkillId.keys(),
  ...skills.filter((skill) => ruleCommonNames.has(skill.skillName) && classesByZeroJobId.has(skill.jobID)).map((skill) => skill.skillID),
]);
const comparedJobIds = new Set([...zeroJobIds, ...conditionalSkillEntries.map((entry) => entry.jobID)]);
const describe = (skillID: string) => {
  const skill = skillById.get(skillID);
  return `${skill?.jobID ?? '-'} | ${skillID} | ${cell(skill?.skillName ?? '(데이터 없음)')}`;
};

push('## 현재 규칙과의 차이', '');
push('### 규칙에 추가될 것 (decisions.ts에만 있음)', '');
table(
  '| jobID | skillID | skillName | stat | 직업 |',
  [...decisionById.entries()]
    .filter(([skillID]) => !ruleSkillIds.has(skillID))
    .map(([skillID, decision]) => `| ${describe(skillID)} | ${decision.stat ? 'O' : ''} | ${cell(decision.classes?.join(', ') ?? '')} |`),
);
push('### 규칙에서 빠질 것 (현재 규칙에만 있음)', '');
push('0차 jobID 스킬과 conditionalSkillEntries에 적은 jobID만 비교한다. 다른 조건부 규칙(해방, 전문기술, 길드)은 아직 검토 범위가 아니다.', '');
table(
  '| jobID | skillID | skillName | 규칙 |',
  [...ruleSkillIds]
    .filter((skillID) => comparedJobIds.has(skillById.get(skillID)?.jobID ?? '') && !decisionById.has(skillID))
    .map((skillID) => `| ${describe(skillID)} | ${(rulesBySkillId.get(skillID) ?? [{ key: 'common-zero' }]).map((rule: { key: string }) => rule.key).join(', ')} |`),
);

push('## 규칙에 적혀 있지만 이 버전 데이터에 없는 skillID', '');
table(
  '| 규칙 | jobID | skillID | skillName |',
  allRules.flatMap((rule) =>
    rule.skills.filter((skill) => !skillById.has(skill.skillID)).map((skill) => `| ${rule.key} | ${skill.jobID} | ${skill.skillID} | ${cell(skill.skillName)} |`),
  ),
);

push('## 아직 검토하지 않은 스킬 수', '');
push('decisions.ts에 없고 excludedZeroSkillNames에도 없는 스킬이다. 지금은 모두 제외된다.', '');
table(
  '| jobID | jobName | 미검토 |',
  groups
    .map((group) => ({ group, count: group.skills.filter((skill) => skill.decision === null).length }))
    .filter(({ count }) => count > 0)
    .map(({ group, count }) => `| ${group.jobID} | ${cell(group.jobName ?? '-')} | ${count} |`),
);

if (namu) {
  const classesByJob = (jobID: string) => classesByZeroJobId.get(jobID) ?? [];
  push('## 나무위키 0차 목록 비교', '');
  push(`- zero/namu.md: 제목 ${namu.headings.length}개, 스킬 줄 ${namu.skills.length}개, 매칭된 skillID ${namuById.size}개`);
  const unknownHeadings = namu.headings.filter((heading) => heading.unknownClasses.length > 0).map((heading) => heading.heading);
  if (unknownHeadings.length > 0) push(`- 직업 목록에 없는 제목: ${unknownHeadings.join(', ')}`);
  const written = new Set(namu.headings.flatMap((heading) => heading.classes));
  const unwritten = Object.keys(finalClassJobIdMap).filter((className) => !written.has(className));
  push(`- 아직 작성하지 않은 직업: ${unwritten.join(', ') || '없음'}`, '');

  push('### 매칭 실패', '');
  table('| 줄 | 제목 | 나무위키 이름 | 내용 |', namuUnmatched);

  push('### 한 줄에 skillID가 여러 개 매칭된 것', '');
  push('같은 이름의 변형(모드, 계열별 등)이다. 모두 보임으로 처리한다.', '');
  table('| 줄 | 제목 | 나무위키 이름 | skillID |', namuMulti);

  push('### 나무위키에 있지만 decisions.ts에 없는 것 (보임, stat 판단 필요)', '');
  table(
    '| jobID | skillID | skillName | 나무위키 직업 | 링크 |',
    [...namuById.entries()]
      .filter(([skillID]) => !decisionById.has(skillID) && !hiddenByDecision.has(skillID))
      .map(([skillID, ref]) => {
        const skill = skillById.get(skillID);
        const allClasses = classesByJob(skill?.jobID ?? '');
        const classes = ref.classes.length === allClasses.length ? '전체' : ref.classes.join(', ');
        return `| ${skill?.jobID} | ${skillID} | ${cell(skill?.skillName ?? '')} | ${cell(classes)} | ${ref.link ? 'O' : ''} |`;
      }),
  );

  push('### decisions.ts에 있지만 나무위키에 없는 것', '');
  push('공통 이름 묶음(commonZeroSkillGroups)은 직업 문서에 없어서 뺐다.', '');
  const commonNames = new Set(commonZeroSkillGroups.flatMap((group) => group.skillNames));
  table(
    '| jobID | skillID | skillName |',
    [...decisionById.keys()]
      .filter((skillID) => zeroSkillIds.has(skillID) && !namuById.has(skillID) && !commonNames.has(skillById.get(skillID)?.skillName ?? ''))
      .map((skillID) => `| ${describe(skillID)} |`),
  );

  push('### 숨김 처리된 스킬 수', '');
  push('나무위키에도 decisions.ts에도 없어서 Electron에서 숨기는 0차 스킬이다. 이벤트·탑승·시스템 더미일 가능성이 크다. 살릴 것은 decisions.ts에 적는다.', '');
  table(
    '| jobID | jobName | 숨김 |',
    groups.map((group) => `| ${group.jobID} | ${cell(group.jobName ?? '-')} | ${group.skills.filter((skill) => !skill.visibility.visible).length} |`),
  );
}

const reportPath = join(zeroDir, `report.${version}.md`);
writeFileSync(reportPath, lines.join('\n'));

console.log(
  `candidates: ${relative(repoRoot, candidatesPath)} (${candidates.zeroJobCount} jobs, ${candidates.skillCount} skills, rules ${candidates.includedCount}, decided ${candidates.decidedCount})`,
);
console.log(`report:     ${relative(repoRoot, reportPath)}`);
if (problems.length > 0) {
  console.log(`decisions.ts 문제 ${problems.length}개: 보고서를 확인한다.`);
  process.exitCode = 1;
}
