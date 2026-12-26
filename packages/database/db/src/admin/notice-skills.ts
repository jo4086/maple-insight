/**
 * 업데이트 공지 본문에서 직업 · 스킬 언급을 뽑는다(공지 기반 스킬 변경, 1단계 분석).
 *
 * 공지 구조(1.2.419 스킬 조정 · 1.2.422 메카닉 리마스터에서 확인, 2026-12-25):
 *   ■ 히어로                 ← 직업 제목(직업 이름과 같을 때). 「■ 1차 스킬 변경점」처럼 직업이 아닌 제목도 있다.
 *   - 레이지 업라이징        ← 스킬 이름(짧고 문장이 아닌 줄)
 *   · 데미지가 … 868%에서 1194%로 증가됩니다.   ← 변경 줄
 *   · 비숍 – 엔젤스 플레지의 속죄의 낙인       ← 「직업 – 스킬, 스킬」 나열
 * 순수 함수만 둔다(파일 · 네트워크 없음). 실행은 analyze-notice-skills.ts.
 */

export type NoticeChange = { text: string; numbers: { from: string; to: string }[] };
export type NoticeMention = {
  /** 직업 제목(없으면 공지 제목에서 정한 직업, 그것도 없으면 null = 공통) */
  job: string | null;
  /** 직업이 아닌 가장 가까운 제목(「1차 스킬 변경점」 · 「공통」 등) */
  heading: string | null;
  name: string;
  /** 'entry' = 「- 스킬」 줄, 'list' = 「· 직업 – 스킬, …」 나열 */
  kind: 'entry' | 'list';
  changes: NoticeChange[];
};

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", middot: '·', ndash: '–', mdash: '—' };

/** 공지 HTML → 줄 목록(블록이 끝나는 곳에서 줄을 나누고 태그 · 엔티티를 지운다) */
export function noticeLines(html: string): string[] {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
    )
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** 「A에서 B로」 수치 쌍 */
export function changeNumbers(text: string): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const m of text.matchAll(/(\d[\d,.]*)\s*(%|초|회|ms|개|명|레벨)?에서\s*(\d[\d,.]*)\s*(%|초|회|ms|개|명|레벨)?\s*(?:으로|로)/g)) out.push({ from: m[1], to: m[3] });
  return out;
}

/** 스킬 이름으로 볼 수 있는 「- …」 줄: 짧고 문장(…다.)이 아니다 */
function entryName(line: string): string | undefined {
  const m = /^-\s*(.+)$/.exec(line);
  if (!m) return undefined;
  const name = m[1].trim();
  if (name.length > 40 || /다\.?$|니다|\.$/.test(name)) return undefined;
  return name;
}

/** 공지가 DB와 다르게 부르는 직업(2026-12-25 1.2.419 스킬 조정 공지 기준). 띄어쓰기 차이(데몬 슬레이어)는 따로 무시한다. */
const JOB_ALIASES: Record<string, string> = { 듀얼블레이드: '듀얼블레이더', 캐논슈터: '캐논마스터' };

/** 공지의 직업 표기 → DB 직업 이름(없으면 undefined) */
export function jobResolver(jobNames: readonly string[]): (text: string) => string | undefined {
  const bare = (t: string) => t.replace(/\s+/g, '');
  const map = new Map(jobNames.map((n) => [bare(n), n]));
  for (const [alias, name] of Object.entries(JOB_ALIASES)) if (jobNames.includes(name)) map.set(alias, name);
  return (text) => map.get(bare(text));
}

export function parseNoticeMentions(lines: string[], { jobNames, titleJob = null }: { jobNames: readonly string[]; titleJob?: string | null }): NoticeMention[] {
  const jobOf = jobResolver(jobNames);
  const mentions: NoticeMention[] = [];
  let job: string | null = titleJob;
  let heading: string | null = null;
  let current: NoticeMention | undefined;
  for (const line of lines) {
    if (line.startsWith('■')) {
      const title = line.slice(1).trim();
      const named = jobOf(title);
      if (named) {
        job = named;
        heading = null;
      } else {
        // 직업이 아닌 제목(「모험가 공통」 · 「V 코어 변경점」 · 「1차 스킬 변경점」)은 직업 구간을 끝낸다. 제목에서 정한 직업은 유지.
        heading = title;
        job = titleJob;
      }
      current = undefined;
      continue;
    }
    const name = entryName(line);
    // 직업 이름 나열(「HEXA 매트릭스 초기화 스크롤 지원」 대상 직업)은 스킬이 아니다.
    if (name && jobOf(name)) {
      current = undefined;
      continue;
    }
    if (name) {
      // 한 줄에 여러 스킬(「블레스 마크, 블레스 마크 숙련, 블레스 마크 완성」): 나눠서 같은 변경 줄을 함께 단다.
      const changes: NoticeChange[] = [];
      const names = name.includes(', ') ? name.split(/,\s*/) : [name];
      for (const n of names) mentions.push((current = { job, heading, name: n.trim(), kind: 'entry', changes }));
      continue;
    }
    const list = /^[·•]\s*(.+?)\s+[–-]\s+(.+)$/.exec(line);
    const listJob = list && jobOf(list[1].trim());
    if (list && listJob) {
      for (const n of list[2].split(/,\s*/)) mentions.push({ job: listJob, heading, name: n.trim(), kind: 'list', changes: [] });
      continue;
    }
    if (current && /^[·•*]/.test(line)) {
      const text = line.replace(/^[·•*]\s*/, '');
      current.changes.push({ text, numbers: changeNumbers(text) });
    }
  }
  return mentions;
}

/** 공지 제목의 클라이언트 버전(「클라이언트 1.2.419(5) …」 → 1.2.419, minor 5) */
export function noticeVersion(title: string): { version: string; minor: string | null } | undefined {
  const m = /클라이언트\s+(\d+\.\d+\.\d+)(?:\((\d+)\))?/.exec(title);
  return m ? { version: m[1], minor: m[2] ?? null } : undefined;
}

/** 공지 제목 괄호 안에서 직업 하나를 정한다(「(메카닉 리마스터)」 → 메카닉, 「(신규 직업 레테)」 → 레테) */
export function titleJob(title: string, jobNames: readonly string[]): string | null {
  const jobOf = jobResolver(jobNames);
  const inner = [...title.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join(' ');
  const found = new Set(inner.split(/[\s,]+/).flatMap((w) => jobOf(w) ?? []));
  return found.size === 1 ? [...found][0] : null;
}

export type SkillRow = { skillID: string; jobID: string; skillName: string; invisible: string };
export type MatchStatus = 'matched' | 'ambiguous' | 'previous' | 'none';
export type MentionMatch = NoticeMention & { status: MatchStatus; skillIds: string[] };

/**
 * 언급을 skillID로 바꾼다.
 * - 직업이 정해진 언급은 그 직업 jobID(+ 5차 공용 4000x · 6차 5000x)에서만 찾는다.
 * - 같은 이름이 여러 개면 보이는 행(invisible=False)을 우선한다. 직업이 정해진 언급은 그 직업 안의 여러 jobID(4차 · 강화 사본 등)를 모두 맞음으로 둔다.
 *   직업이 없는 언급에서 보이는 행이 서로 다른 jobID에 여럿이면 ambiguous. 단 「모험가 공통」처럼 「…공통」 제목 아래는 여러 직업 공용이 맞으므로 matched.
 * - 이번 버전에 없고 이전 버전에만 있으면 previous(삭제 · 이름 변경 후보).
 */
export function matchMentions(
  mentions: NoticeMention[],
  { skills, previous = [], jobIds }: { skills: SkillRow[]; previous?: SkillRow[]; jobIds: Record<string, readonly string[]> },
): MentionMatch[] {
  const byName = (rows: SkillRow[]) => {
    const map = new Map<string, SkillRow[]>();
    for (const r of rows) {
      const k = r.skillName.trim();
      map.set(k, [...(map.get(k) ?? []), r]);
    }
    return map;
  };
  const now = byName(skills);
  const old = byName(previous);
  const shared = (id: string) => /^4000[0-5]$|^5000\d$/.test(id);
  return mentions.map((m) => {
    const scope = (rows: SkillRow[]) => {
      const ids = m.job ? jobIds[m.job] : undefined;
      return ids ? rows.filter((r) => ids.includes(String(r.jobID)) || shared(String(r.jobID))) : rows;
    };
    const rows = scope(now.get(m.name) ?? []);
    if (!rows.length) return { ...m, status: scope(old.get(m.name) ?? []).length ? 'previous' : 'none', skillIds: [] };
    const visible = rows.filter((r) => r.invisible !== 'True');
    const pick = visible.length ? visible : rows;
    const jobsOf = new Set(pick.map((r) => String(r.jobID)));
    return { ...m, status: !m.job && !/공통$/.test(m.heading ?? '') && jobsOf.size > 1 ? 'ambiguous' : 'matched', skillIds: pick.map((r) => String(r.skillID)) };
  });
}
