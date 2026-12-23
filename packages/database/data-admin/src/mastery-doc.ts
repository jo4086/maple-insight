/**
 * 6차 마스터리 코어 사용자 문서(packages/game-data/skill/src/sixth/md/mastery-core.md) 읽기와 원본 대응.
 * 규칙(사용자, 2026-12-23):
 * - 직업마다 마스터리 코어는 정확히 4개(점 3개 줄 `9.1.3. 제목`).
 * - 아래 줄(점 4개)은 구성, 첫 줄이 대표. 점 5개 줄은 구성의 세부 형태(호영 「허/실」, 패스파인더 「(디스차지)」).
 * - 구성이 있으면 제목은 축약일 수 있어(카데나 「논체인아츠 VI(1)」) 쓰지 않는다. 구성이 없으면 제목 하나가 구성이다.
 * - 제목 괄호는 메모. 「이전」이 들어간 절(메카닉 리마스터 이전)은 쓰지 않는다.
 * 원본 대응:
 * - 이름이 같은 원본 행 중 invisible False는 결합 구성(초록 띠), 모두 invisible True면 조건부 부속(주황, 설명 있는 것).
 * - 문서에 없는 보이는 스킬: 구성의 설명에 이름이 나오면 그 구성의 부속(섀도어 분쇄 VI ← 암살 VI),
 *   아니면 스킬 코어 예외(<jobID>1500 아래의 스킬 코어, 듀얼블레이더 암영난참).
 */
import type { SkillSignal } from './skill-signals';
import { sixthSkillCoreStart } from './skill-signals';

export type MasteryDocCore = { title: string; members: string[] };
export type MasteryDocJob = { name: string; cores: MasteryDocCore[] };

export function parseMasteryDoc(md: string): MasteryDocJob[] {
  const jobs: MasteryDocJob[] = [];
  let current: MasteryDocJob | null = null;
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim();
      // 괄호 메모는 앞에 공백이 있는 것만 뗀다(「아크메이지(불,독)」은 이름).
      current = /이전/.test(heading) ? null : { name: heading.replace(/\s+\(.*\)\s*$/, '').trim(), cores: [] };
      if (current) jobs.push(current);
      continue;
    }
    const m = /^(\d+(?:\.\d+)+)\.?\s+(.+)$/.exec(line);
    if (!m || !current) continue;
    const depth = m[1].split('.').length;
    // `x.1.*`만 마스터리 코어다. `x.2. 강화 코어` 같은 다른 절(칼리)은 건너뛴다.
    if (m[1].split('.')[1] !== '1') continue;
    const text = m[2].trim();
    if (depth === 3) current.cores.push({ title: text, members: [] });
    else if (depth >= 4 && current.cores.length) current.cores[current.cores.length - 1].members.push(text);
  }
  for (const job of jobs) for (const core of job.cores) if (!core.members.length) core.members = core.title.split(/\s*\/\s*/).filter(Boolean);
  return jobs;
}

export type MasteryCore = {
  title: string;
  /** 결합 구성(보이는 행). 0번이 대표 */
  members: SkillSignal[];
  /** 조건부 부속(invisible이지만 인게임에 보임): 부모 skillID → 부속 */
  parts: { parent: SkillSignal; part: SkillSignal }[];
};

export type MasteryResult = {
  cores: MasteryCore[];
  /** <jobID>1500 아래인데 스킬 코어인 것 */
  skillCoreExtras: SkillSignal[];
  problems: string[];
  /** 문서에 없지만 이름 앞부분으로 코어에 넣은 것(확인 필요) */
  guessed: string[];
};

/** 문서의 한 직업을 원본 6차 jobID 마스터리 범위(< <jobID>1500)에 대응한다. */
/** 이름 비교: 공백 무시, 로마 숫자 한 글자(Ⅱ)는 II로 */
const normName = (s: string) => s.replace(/\s+/g, '').replaceAll('Ⅱ', 'II').replaceAll('Ⅲ', 'III');
const same_ = (a: string, b: string) => normName(a) === normName(b);
/** 「파초풍 : 허/실 VI」 → 「파초풍」 */
const base = (s: string) => s.split(' : ')[0].trim();

export function resolveMastery(job: MasteryDocJob, signals: SkillSignal[], sixthJobId: string): MasteryResult {
  const start = sixthSkillCoreStart(sixthJobId);
  const rows = signals.filter((s) => s.jobId === sixthJobId && Number(s.skillId) < start).sort((a, b) => Number(a.skillId) - Number(b.skillId));
  const problems: string[] = [];
  const full = (s: SkillSignal) => s.hasHelp && s.hasLevelDesc;
  const used = new Set<string>();
  const cores: MasteryCore[] = job.cores.map((core) => {
    const members: SkillSignal[] = [];
    const parts: MasteryCore['parts'] = [];
    for (const name of core.members) {
      const same = rows.filter((s) => same_(s.name, name));
      if (!same.length) {
        problems.push(`${job.name} 마스터리 「${core.title}」: 원본에 없는 이름 ${name}`);
        continue;
      }
      const visible = same.filter((s) => !s.invisible);
      if (visible.length) members.push(...visible);
      else {
        const shown = same.filter(full).length ? same.filter(full) : same.filter((s) => s.hasHelp).slice(0, 1);
        const pick = shown.length ? shown : [same[0]];
        // 부모: 같은 코어의 앞 구성(세부 형태는 바로 위 구성)
        const parent = members[members.length - 1];
        if (parent) for (const p of pick) parts.push({ parent, part: p });
        else members.push(...pick);
      }
      same.forEach((s) => used.add(s.skillId));
    }
    return { title: core.title, members, parts };
  });
  if (cores.length !== 4) problems.push(`${job.name} 6차 마스터리 코어: 문서에 ${cores.length}개, 4개여야 한다`);
  const skillCoreExtras: SkillSignal[] = [];
  const guessed: string[] = [];
  for (const s of rows) {
    if (s.invisible || used.has(s.skillId)) continue;
    // 이름 앞부분(「 : 」 앞)이 같은 구성이 있으면 그 코어의 구성(호영 파초풍 : 허/실 VI ← 파초풍 : 천 VI)
    const kin = s.name.includes(' : ') ? cores.find((c) => c.members.some((m) => m.name.includes(' : ') && base(m.name) === base(s.name))) : undefined;
    if (kin) {
      kin.members.push(s);
      used.add(s.skillId);
      guessed.push(`${job.name} 마스터리 「${kin.title}」에 ${s.name}(${s.skillId}) 넣음: 문서에 없고 이름 앞부분이 같음`);
      continue;
    }
    const owner = cores.flatMap((c) => c.members.map((m) => ({ c, m }))).find(({ m }) => m.help.includes(s.name));
    if (owner) {
      owner.c.parts.push({ parent: owner.m, part: s });
      // 같은 이름 invisible 사본은 내부 스킬로 둔다.
      rows.filter((x) => x.name === s.name).forEach((x) => used.add(x.skillId));
    } else skillCoreExtras.push(s);
  }
  return { cores, skillCoreExtras, problems, guessed };
}
