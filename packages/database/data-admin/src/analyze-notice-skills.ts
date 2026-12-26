/**
 * 업데이트 공지의 직업 · 스킬 언급을 skillID에 맞춰 보는 분석(공지 기반 스킬 변경 1단계, 읽기 전용).
 *   pnpm --filter @maple/data-admin run analyze:notice-skills [-- --refresh]
 * - 공지 목록 · 본문: 넥슨 Open API(키 NEXON_API_KEY, packages/database/db/.env). 본문은 data/notices/<id>.json에 저장해 다시 받지 않는다(--refresh면 다시).
 * - 스킬: data/production/<버전>/json/ms_skill.json, 직업 jobID: DB 직업 목록.
 * - 출력: apps/electron/docs/REQUESTS/notice-skill-report.md(사람이 보는 보고서), data/notices/mentions-<버전>.json(언급 · 매칭 결과).
 * DB · 생성 JSON은 고치지 않는다.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compareSkillBondVersions, listJobClasses } from '@maple/db/admin';
import { config } from 'dotenv';

import { matchMentions, noticeLines, noticeVersion, parseNoticeMentions, titleJob, type MentionMatch, type SkillRow } from '@maple/db/admin/notice-skills';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
config({ path: join(repo, 'packages/database/db/.env'), quiet: true });
const refresh = process.argv.includes('--refresh');
const api = 'https://open.api.nexon.com/maplestory/v1/notice-update';
const cacheDir = join(repo, 'data/notices');
mkdirSync(cacheDir, { recursive: true });

async function get<T>(url: string): Promise<T> {
  const key = process.env.NEXON_API_KEY?.trim();
  if (!key) throw new Error('NEXON_API_KEY가 없습니다(packages/database/db/.env).');
  const response = await fetch(url, { headers: { 'x-nxopen-api-key': key }, signal: AbortSignal.timeout(20_000) });
  // 응답 본문 · 헤더는 출력하지 않는다(키가 섞일 일은 없지만 상태 코드만 알린다).
  if (!response.ok) throw new Error(`공지 요청 실패: HTTP ${response.status}`);
  return (await response.json()) as T;
}

type Notice = { notice_id: number; title: string; url: string; date: string };
type Detail = { title: string; url: string; contents: string; date: string };

const versions = readdirSync(join(repo, 'data/production'))
  .filter((v) => existsSync(join(repo, 'data/production', v, 'json/ms_skill.json')))
  .sort(compareSkillBondVersions);
const { update_notice: notices } = await get<{ update_notice: Notice[] }>(api);
const jobs = (await listJobClasses()) as unknown as { displayName: string; advancements: { jobId: string }[] }[];
const jobNames = jobs.map((j) => j.displayName);
const jobIds = Object.fromEntries(jobs.map((j) => [j.displayName, j.advancements.map((a) => String(a.jobId))]));

async function detail(id: number): Promise<Detail> {
  const file = join(cacheDir, `${id}.json`);
  if (!refresh && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as Detail;
  const data = await get<Detail>(`${api}/detail?notice_id=${id}`);
  writeFileSync(file, JSON.stringify(data));
  return data;
}

const readSkills = (v: string): SkillRow[] => JSON.parse(readFileSync(join(repo, 'data/production', v, 'json/ms_skill.json'), 'utf8'));
const report: string[] = [
  '# 공지 기반 스킬 언급 분석 보고서',
  '',
  `- 생성: \`pnpm --filter @maple/data-admin run analyze:notice-skills\` (${new Date().toISOString().slice(0, 10)})`,
  '- 설계: [notice-skill-changes.md](./notice-skill-changes.md). 상태 뜻: 맞음(직업 범위 안에서 skillID를 찾음, 「…공통」 제목은 여러 직업 공용) · 애매(직업 없이 여러 직업에 같은 이름) · 이전만(이번 버전에 없고 이전 버전에 있음: 삭제 · 이름 변경 후보) · 없음(스킬이 아닌 줄 · 효과 이름 등)',
  '',
];
const summary: string[] = ['| 버전 | 공지 | 언급 | 맞음 | 애매 | 이전만 | 없음 |', '|---|---|---|---|---|---|---|'];
const details: string[] = [];

for (const version of versions) {
  const own = notices.filter((n) => noticeVersion(n.title)?.version === version);
  if (!own.length) continue;
  const skills = readSkills(version);
  const prev = versions[versions.indexOf(version) - 1];
  const previous = prev ? readSkills(prev) : [];
  const all: (MentionMatch & { noticeId: number })[] = [];
  for (const n of own.sort((a, b) => a.notice_id - b.notice_id)) {
    const d = await detail(n.notice_id);
    const mentions = parseNoticeMentions(noticeLines(d.contents), { jobNames, titleJob: titleJob(n.title, jobNames) });
    const matched = matchMentions(mentions, { skills, previous, jobIds });
    all.push(...matched.map((m) => ({ ...m, noticeId: n.notice_id })));
    const count = (s: string) => matched.filter((m) => m.status === s).length;
    summary.push(
      `| ${version} | [${n.notice_id}](${n.url}) ${n.title.replace(/^클라이언트 \S+ 업데이트 안내\s*/, '') || '(본문)'} | ${matched.length} | ${count('matched')} | ${count('ambiguous')} | ${count('previous')} | ${count('none')} |`,
    );
  }
  writeFileSync(join(cacheDir, `mentions-${version}.json`), JSON.stringify(all, null, 1));

  // 직업별 언급 스킬 수(맞음 · 애매만, 같은 skillID는 한 번)
  const perJob = new Map<string, Set<string>>();
  for (const m of all)
    if (m.status === 'matched' || m.status === 'ambiguous')
      for (const id of m.skillIds.slice(0, 1)) (perJob.get(m.job ?? '(공통)') ?? perJob.set(m.job ?? '(공통)', new Set()).get(m.job ?? '(공통)')!).add(id);
  const pick = (s: string, limit = 40) =>
    [...new Map(all.filter((m) => m.status === s).map((m) => [`${m.job ?? '공통'}|${m.name}`, m])).values()]
      .slice(0, limit)
      .map((m) => `\`${m.job ?? '공통'}\` ${m.name}${m.skillIds.length ? ' (' + m.skillIds.join(', ') + ')' : ''}`);
  details.push(
    `## ${version}`,
    '',
    `언급된 직업 ${perJob.size}: ` + [...perJob].map(([j, s]) => `${j} ${s.size}`).join(' · '),
    '',
    `**애매** (${pick('ambiguous', 999).length}): ` + (pick('ambiguous').join(' · ') || '없음'),
    '',
    `**이전만** (${pick('previous', 999).length}): ` + (pick('previous').join(' · ') || '없음'),
    '',
    `**없음** (${pick('none', 999).length}, 앞 40개): ` + (pick('none').join(' · ') || '없음'),
    '',
  );
}

const reportPath = join(repo, 'apps/electron/docs/REQUESTS/notice-skill-report.md');
writeFileSync(reportPath, [...report, ...summary, '', ...details].join('\n'));
console.log(summary.join('\n'));
