/**
 * 6차 마스터리 코어 사용자 문서(packages/game-data/skill/src/sixth/md/mastery-core.md) 읽기와 원본 대응.
 * 규칙(사용자, 2026-12-23):
 * - 직업마다 마스터리 코어는 정확히 4개(점 3개 줄 `9.1.3. 제목`).
 * - 아래 줄(점 4개)은 구성, 첫 줄이 대표. 점 5개 줄은 구성의 세부 형태(호영 「허/실」, 패스파인더 「(디스차지)」).
 * - 구성이 있으면 제목은 축약일 수 있어(카데나 「논체인아츠 VI(1)」) 쓰지 않는다. 구성이 없으면 제목 하나가 구성이다.
 * - 제목 괄호는 메모. 버전이 붙은 절은 그 버전에만 쓴다: 「(1.2.422 리마스터 이전)」은 1.2.422 미만, 「(1.2.422 리마스터 후)」는 1.2.422 이상.
 * - 구성 중 이름에 VI가 없는 스킬(마스터리 코어를 열면 새로 생기는 스킬: 퓨리어스 엣지)이 제목에 없으면 제목 뒤에 「 / 이름」으로 붙인다.
 *   제목을 일부러 줄인 코어(에반 「스위프트 / 썬더 VI」)의 VI 구성은 붙이지 않는다.
 * 원본 대응:
 * - 이름이 같은 원본 행 중 invisible False는 결합 구성(초록 띠), 모두 invisible True면 조건부 부속(주황, 설명 있는 것).
 * - 제목 스킬의 형태(「제목 : 형태」, 제논 퍼지롭 매스커레이드 VI : 폭격)는 invisible이어도 구성(부속 아님).
 * - 문서에 없는 보이는 스킬: 구성의 설명에 이름이 나오면 그 구성의 부속(섀도어 분쇄 VI ← 암살 VI),
 *   아니면 스킬 코어 예외(<jobID>1500 아래의 스킬 코어, 듀얼블레이더 암영난참).
 */
import type { SkillSignal } from './skill-signals';
import { isDerivedAttack, sixthSkillCoreStart } from './skill-signals';

export type MasteryDocCore = {
  title: string;
  members: string[];
  /** 「(부속)」 줄: 바로 위 단계 줄의 스킬 아래 부속(호영 천지만물 ← 강화된 멸화염 : 천 VI) */
  partLines?: { name: string; parent: string }[];
};
export type MasteryDocJob = { name: string; cores: MasteryDocCore[] };

/** 버전 비교(1.2.419 < 1.2.422) */
export function compareVersion(a: string, b: string): number {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/**
 * 절 제목의 버전 조건: 「(1.2.422 … 이전)」은 미만, 「(1.2.422 … 후·이후·버전·추가)」는 이상.
 * version이 없으면 「이전」 절만 뺀다. 5차 강화 코어 문서(enhancement-core.md)도 같은 규칙.
 */
export function sectionApplies(heading: string, version?: string): boolean {
  const m = /\((\d+\.\d+\.\d+)[^)]*?(이전|이후|후|버전|추가)\s*\)/.exec(heading);
  if (!m) return true;
  if (!version) return m[2] !== '이전';
  return m[2] === '이전' ? compareVersion(version, m[1]) < 0 : compareVersion(version, m[1]) >= 0;
}

const docName = (s: string) => s.replace(/^\[[^\]]*\]\s*/, '').replace(/\s+/g, '');

export function parseMasteryDoc(md: string, version?: string): MasteryDocJob[] {
  const jobs: MasteryDocJob[] = [];
  let current: MasteryDocJob | null = null;
  // 단계별 마지막 줄 이름(「(부속)」 줄의 부모 찾기)
  const lastAt = new Map<number, string>();
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim();
      // 괄호 메모는 앞에 공백이 있는 것만 뗀다(「아크메이지(불,독)」은 이름).
      current = !sectionApplies(heading, version) ? null : { name: heading.replace(/\s+\(.*\)\s*$/, '').trim(), cores: [] };
      if (current) jobs.push(current);
      continue;
    }
    const m = /^(\d+(?:\.\d+)+)\.?\s+(.+)$/.exec(line);
    if (!m || !current) continue;
    const depth = m[1].split('.').length;
    // `x.1.*`만 마스터리 코어다. `x.2. 강화 코어` 같은 다른 절(칼리)은 건너뛴다.
    if (m[1].split('.')[1] !== '1') continue;
    const raw2 = m[2].trim();
    // 「이름 (부속)」: 문서 위 단계 줄의 부속. 이름이 이미 구성이면 남은 같은 이름 행(강화된 형태)을 부속으로 쓴다.
    const isPart = /\s*\(부속\)$/.test(raw2);
    const text = raw2.replace(/\s*\(부속\)$/, '');
    lastAt.set(depth, text);
    if (isPart && depth >= 5 && current.cores.length) {
      const core = current.cores[current.cores.length - 1];
      core.partLines = [...(core.partLines ?? []), { name: text, parent: lastAt.get(depth - 1) ?? '' }];
      continue;
    }
    if (depth === 3) current.cores.push({ title: text, members: [] });
    else if (depth >= 4 && current.cores.length) {
      const core = current.cores[current.cores.length - 1];
      core.members.push(text);
      // 새로 생기는 스킬(이름에 VI 없음)은 제목에 없으면 붙인다.
      if (depth === 4 && !/\bVI\b/.test(text) && !core.title.split(/\s*\/\s*/).some((t) => docName(t) === docName(text))) core.title += ' / ' + text;
    }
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
        // 제목 스킬의 형태(제논 「퍼지롭 매스커레이드 VI : 폭격」)는 invisible이어도 구성이다. 형태마다 아래에 제 부속을 둔다.
        const form = normName(name).startsWith(normName(core.title) + ':');
        if (parent && !form) for (const p of pick) parts.push({ parent, part: p });
        else members.push(...pick);
      }
      same.forEach((s) => used.add(s.skillId));
    }
    // 「(부속)」 줄: 아직 안 쓴 보이는 행, 없으면 설명이 다 찬 invisible 행(더미는 이미 빠져 있다).
    const claimed = new Set([...members, ...parts.map((p) => p.part)].map((x) => x.skillId));
    for (const line of core.partLines ?? []) {
      const parent = members.find((x) => same_(x.name, line.parent));
      const same = rows.filter((s) => same_(s.name, line.name) && !claimed.has(s.skillId));
      const visible = same.filter((s) => !s.invisible);
      // 지속 공격 같은 파생 행(호영 지진쇄 : 지 VI 164141025)은 뺀다.
      const base = rows.find((s) => same_(s.name, line.name) && !s.invisible);
      const pick = visible.length ? visible : same.filter((s) => full(s) && !(base && isDerivedAttack(base.help, s.help)));
      if (!parent || !pick.length) {
        problems.push(`${job.name} 마스터리 「${core.title}」: 부속 ${line.name}(← ${line.parent})을 찾지 못함`);
        continue;
      }
      for (const p of pick) {
        parts.push({ parent, part: p });
        claimed.add(p.skillId);
      }
      rows.filter((s) => same_(s.name, line.name)).forEach((s) => used.add(s.skillId));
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

/**
 * 코어 합성 아이콘 문서(packages/game-data/skill/src/sixth/md/mastery-icon.md, 사용자 2026-12-23).
 * `## 직업` 아래 `- 이름(좌) / 이름(우) / 이름(상)`. 위치 표시는 조각 순서를 정한다:
 * 2개 [좌, 우](\\ 왼쪽 아래 · 오른쪽 위), 3개 [상, 좌, 우](Y), 4개 [상, 우, 하, 좌](X). 표시가 없으면 적은 순서.
 * 줄마다 이름 목록(조각 순서)을 돌려준다. 어느 코어의 줄인지는 이름으로 찾는다(iconOrder).
 */
export function parseMasteryIcons(md: string): Map<string, string[][]> {
  const slots: Record<number, string[]> = { 2: ['좌', '우'], 3: ['상', '좌', '우'], 4: ['상', '우', '하', '좌'] };
  const jobs = new Map<string, string[][]>();
  let current: string[][] | null = null;
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## '))
      jobs.set(
        line
          .slice(3)
          .replace(/\s+\(.*\)\s*$/, '')
          .trim(),
        (current = []),
      );
    else if (line.startsWith('- ') && current) {
      const items = line
        .slice(2)
        .split(/\s+\/\s+/)
        .map((x) => {
          const m = /^(.*?)\s*\((좌|우|상|하)\)\s*$/.exec(x.trim());
          return m ? { name: m[1].trim(), at: m[2] } : { name: x.trim(), at: '' };
        });
      const order = slots[items.length];
      if (order && items.every((x) => x.at)) items.sort((a, b) => order.indexOf(a.at) - order.indexOf(b.at));
      current.push(items.map((x) => x.name));
    }
  }
  return jobs;
}

/** 아이콘 이름 비교: 공백·대괄호 무시, 끝 로마 숫자 오타(V/VI) 허용 */
const iconName = (s: string) => normName(s.replace(/^\[[^\]]*\]\s*/, '')).replace(/V?I*$/, '');

/**
 * 코어 합성 아이콘 skillID(조각 순서). 아이콘 문서 줄 중 이 코어의 스킬 이름이 가장 많이 겹치는 줄을 쓰고,
 * 없으면 제목 이름 순서. 이름은 구성 → 부속 순으로 찾는다. 하나라도 못 찾으면 undefined(앱이 제목 순서로 채움).
 */
export function iconOrder(core: MasteryCore, lines: string[][] | undefined): string[] | undefined {
  const candidates = [...core.members, ...core.parts.map((p) => p.part)];
  const find = (name: string) =>
    (
      candidates.find((c) => normName(c.name) === normName(name)) ??
      candidates.find((c) => iconName(c.name) === iconName(name)) ??
      // 제목 줄임(「매시브 파이어 : SPLASH-F VI / IRON-B VI」의 IRON-B VI)
      candidates.find((c) => normName(c.name).endsWith(':' + normName(name)))
    )?.skillId;
  const scored = (lines ?? []).map((line) => ({ line, hits: line.filter((n) => find(n)).length })).sort((a, b) => b.hits - a.hits);
  const names = scored[0]?.hits ? scored[0].line : core.title.split(/\s*\/\s*/);
  const ids = names.map(find);
  if (ids.every(Boolean) && ids.length > 1) return ids as string[];
  // 제목이 한 이름인데 구성이 여럿(제논 퍼지롭 매스커레이드 VI : 저격 · 폭격)이면 구성 순서
  const forms = core.members.every((m) => normName(m.name).startsWith(normName(core.title) + ':'));
  if (forms && core.members.length > 1 && core.members.length <= 6) return core.members.map((m) => m.skillId);
  return ids.every(Boolean) ? (ids as string[]) : undefined;
}

/**
 * 6차 스킬 코어 묶음 문서(packages/game-data/skill/src/sixth/md/skill-core.md, 사용자 2026-12-24).
 * 직업마다 스킬 코어 묶음은 3개. 스킬 4개 이상인 직업은 `## 직업` 아래 `- 대표 / 스킬`로 한 묶음을 적는다(에반 드래곤 소어 / 버티컬 피니셔).
 */
export function parseSkillCoreGroups(md: string): Map<string, string[][]> {
  const jobs = new Map<string, string[][]>();
  let current: string[][] | null = null;
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## '))
      jobs.set(
        line
          .slice(3)
          .replace(/\s+\(.*\)\s*$/, '')
          .trim(),
        (current = []),
      );
    else if (line.startsWith('- ') && current)
      current.push(
        line
          .slice(2)
          .split(/\s*\/\s*/)
          .map((x) => x.trim())
          .filter(Boolean),
      );
  }
  return jobs;
}

/** 스킬 코어 이름 비교(공백 무시) */
export const sameSkillName = (a: string, b: string) => normName(a) === normName(b);
