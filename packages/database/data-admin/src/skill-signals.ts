/**
 * 스킬 관계 추론에 쓰는 원본 신호와 6차 스킬 코어 부속 추론(사용자 규칙 2026-12-23).
 * 신호: invisible · 설명(ms_skillH desc·h·pdesc·ph·hch) · 레벨 설명(ms_skillLevel levelDesc) · 아이콘(추출본 icon.png 해시).
 * 판단 근거:
 * - 설명·힌트·레벨 설명이 모두 비면 내부 스킬일 가능성이 크다.
 * - 부모와 아이콘이 다르면 조건부로 인게임에 실제로 보인다는 근거다.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type SkillSignal = {
  skillId: string;
  jobId: string;
  name: string;
  invisible: boolean;
  /** ms_skillH의 h(설명에 다른 스킬 이름이 나오는지 볼 때 쓴다) */
  help: string;
  /** ms_skillH의 desc·h·pdesc·ph·hch 중 하나라도 있다 */
  hasHelp: boolean;
  /** ms_skillLevel에 레벨 설명이 하나라도 있다 */
  hasLevelDesc: boolean;
  /** 아이콘 해시(추출본이 없으면 빈 문자열) */
  icon: string;
  /** 더미: 같은 이름 묶음에서 설명이 빈 행(dummySkills) */
  dummy?: boolean;
};

export type RawSkill = { skillID: string; jobID: string; skillName: string | null; invisible: string; skillDesc?: string | null };
export type RawHelp = { skillID: string; desc?: string | null; h?: string | null; pdesc?: string | null; ph?: string | null; hch?: string | null };

/**
 * @param dataRoot 버전 JSON 폴더(…/data/production/<버전>/json)
 * @param iconRoots 아이콘 추출본 버전 폴더들(앞에서부터 찾는다: 이 버전에 없으면 앞 버전)
 */
export function loadSkillSignals(dataRoot: string, iconRoots: string[]): { rows: RawSkill[]; signals: Map<string, SkillSignal> } {
  const read = <T>(name: string): T => JSON.parse(readFileSync(join(dataRoot, name), 'utf8')) as T;
  const rows = read<RawSkill[]>('ms_skill.json');
  const help = new Map(read<RawHelp[]>('ms_skillH.json').map((r) => [String(r.skillID), r]));
  const levelDesc = new Set<string>();
  for (const r of read<{ skillID: string; levelDesc: string | null }[]>('ms_skillLevel.json')) if ((r.levelDesc ?? '').trim()) levelDesc.add(String(r.skillID));
  const icon = (jobId: string, skillId: string) => {
    for (const root of iconRoots) {
      const path = join(root, jobId, skillId, 'icon.png');
      if (existsSync(path)) return createHash('md5').update(readFileSync(path)).digest('hex');
    }
    return '';
  };
  const signals = new Map<string, SkillSignal>();
  for (const r of rows) {
    const id = String(r.skillID);
    const h = help.get(id);
    signals.set(id, {
      skillId: id,
      jobId: String(r.jobID),
      name: (r.skillName ?? '').trim(),
      invisible: String(r.invisible) === 'True',
      help: h?.h ?? '',
      hasHelp: !!h && [h.desc, h.h, h.pdesc, h.ph, h.hch].some((v) => (v ?? '').trim()),
      hasLevelDesc: levelDesc.has(id),
      // 아이콘은 읽기 비용이 커서 6차 스킬 코어처럼 필요한 곳만 lazy로 채운다.
      get icon() {
        const value = icon(String(r.jobID), id);
        Object.defineProperty(this, 'icon', { value });
        return value;
      },
    });
  }
  for (const id of dummySkills(rows, help)) signals.get(id)!.dummy = true;
  return { rows, signals };
}

/**
 * 더미 스킬(사용자 규칙 2026-12-24). invisible 여부와 상관없이 목록에서 숨긴다.
 * - 같은 jobID에서 이름이 같은 행이 여럿이면(「이름 - 꼬리」도 같은 이름으로 본다: 느와르 카르트 VI - 반전 카드)
 *   ms_skill skillDesc가 비었거나 ms_skillH desc · h 중 하나라도 빈 행은 더미(그런 행은 ms_skillLevel levelDesc도 비어 있다).
 * - 묶음의 모든 행이 비면 건드리지 않는다(이름 하나뿐인 스킬과 같다).
 * - 설명이 다 찬 같은 이름 행은 더미가 아니다: 아이콘이 다르면 조건부로 바뀌는 스킬(부속), 같으면 사본.
 */
export function dummySkills(rows: RawSkill[], help: Map<string, RawHelp>): string[] {
  const empty = (r: RawSkill) => {
    const h = help.get(String(r.skillID));
    return !(r.skillDesc ?? '').trim() || !(h?.desc ?? '').trim() || !(h?.h ?? '').trim();
  };
  const groups = new Map<string, RawSkill[]>();
  for (const r of rows) {
    const name = (r.skillName ?? '').trim().split(' - ')[0].trim();
    if (!name) continue;
    const key = String(r.jobID) + '|' + name;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const out: string[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const dummies = group.filter(empty);
    if (dummies.length < group.length) out.push(...dummies.map((r) => String(r.skillID)));
  }
  return out;
}

/** variant: 부모와 이름이 같은 변형(설명이 다 차 있고 텍스트가 조금 다르다: 소드 오브 버닝 소울 고정 상태). 이름이 같아도 사본이 아니라 부속 */
export type PartMember = { skillId: string; skillName: string; show: boolean; note?: string; variant?: boolean };
/** source doc: 문서(mastery-core.md)가 정한 부속(DB seed 대상). 없으면 원본에서 추론한 부속 */
export type SixthPart = { parent: string; parentName: string; promoted?: boolean; source?: 'doc'; members: PartMember[] };

/** 6차 직업 jobID에서 스킬 코어가 시작하는 skillID */
export const sixthSkillCoreStart = (jobId: string) => Number(jobId + '1500');

/**
 * 6차 스킬 코어(skillID ≥ <jobID>1500)의 부모 3개와 부속.
 * - 부모: invisible False. 3개보다 적으면 어느 부모와도 이름·이름 앞부분·설명으로 이어지지 않는 이름을 부모로 올린다(아크 원초의 격류).
 * - 부속의 부모: 같은 이름 → 이름 앞부분이 부모 이름(「다크니스 오브 그레이스 : 비홀더 쇼크」) → 부모 설명에 이름이 나옴(무아지경 → 암살 : 멸)
 *   → 바로 앞 부모 → 바로 뒤 부모(스킬 코어만, 마스터리 범위는 자리로 붙이지 않는다). 렌처럼 부속이 부모보다 앞에 올 수 있다.
 * - 보임(show): 부모와 아이콘이 다르거나, 이름이 다르고 설명·레벨 설명이 다 있다(신궁 리썰 버스트).
 *   같은 (이름, 아이콘) 묶음 안에서는 설명·레벨 설명이 다 있는 것 → 없으면 설명 있는 첫 행 → 없으면 첫 행(확인 필요 표시).
 *   나머지는 내부 스킬(낙화 161141505처럼 아이콘이 같고 값이 비었다).
 */
/** extraParents: <jobID>1500 아래에 있는 스킬 코어(마스터리 문서에 없는 보이는 스킬, 예: 듀얼블레이더 암영난참·아크 원초의 격류) */
export function inferSixthParts(signals: SkillSignal[], sixthJobId: string, extraParents: SkillSignal[] = []): { parents: SkillSignal[]; parts: SixthPart[] } {
  return inferParts(signals, sixthJobId, 'skill', extraParents);
}

/**
 * range: skill = 스킬 코어(≥ <jobID>1500, 부모 3개), mastery = 마스터리 코어(< <jobID>1500, 부모는 invisible False 전부).
 * 마스터리 범위의 부속 예: 히어로 오라 블레이드 VI ← 파이널 블레이드(설명에 나오고 아이콘이 따로 있다).
 * 마스터리 코어의 묶음(4개) 자체는 추론하지 않는다: 사용자 데이터(@maple/data-skill/sixth의 sixthClassMasteryCoreMap)로만 정한다.
 */
export function inferParts(
  signals: SkillSignal[],
  sixthJobId: string,
  range: 'skill' | 'mastery',
  extraParents: SkillSignal[] = [],
): { parents: SkillSignal[]; parts: SixthPart[] } {
  const start = sixthSkillCoreStart(sixthJobId);
  const rows = signals
    .filter((s) => s.jobId === sixthJobId && (range === 'skill' ? Number(s.skillId) >= start : Number(s.skillId) < start))
    .sort((a, b) => Number(a.skillId) - Number(b.skillId));
  const full = (s: SkillSignal) => s.hasHelp && s.hasLevelDesc;
  const parents = [...extraParents, ...rows.filter((s) => !s.invisible)];
  if (range === 'skill' && parents.length < 3) {
    const linked = (n: string) => parents.some((p) => n === p.name || n.startsWith(p.name) || p.help.includes(n));
    for (const n of [...new Set(rows.map((s) => s.name))].filter((x) => !linked(x))) {
      const group = rows.filter((s) => s.name === n);
      parents.push(group.find(full) ?? group.find((s) => s.hasHelp) ?? group[0]);
    }
    parents.sort((a, b) => Number(a.skillId) - Number(b.skillId));
  }
  const ownerOf = (s: SkillSignal): SkillSignal | undefined => {
    // 마스터리 범위: 다른 jobID에 보이는 스킬로 있는 이름(섀도어 다크 사이트)은 설명에 나와도 부속이 아니다.
    if (range === 'mastery' && signals.some((x) => x.name === s.name && x.jobId !== sixthJobId && !x.invisible)) return undefined;
    const same = parents.find((p) => p.name === s.name);
    if (same) return same;
    const prefix = parents.filter((p) => s.name.startsWith(p.name)).sort((a, b) => b.name.length - a.name.length)[0];
    if (prefix) return prefix;
    // 이름에 부모 이름(VI 뗀 것)이 들어 있으면 그 부모(신궁 인핸스 스나이핑 VI·얼티밋 스나이핑 ← 스나이핑 VI). 긴 이름 먼저.
    const core = (p: SkillSignal) => p.name.replace(/\s*VI$/, '').trim();
    const contains = parents.filter((p) => core(p).length > 1 && s.name.includes(core(p))).sort((a, b) => core(b).length - core(a).length)[0];
    if (contains) return contains;
    const base = s.name.split(/ : |-/)[0];
    const mention = parents.find((p) => p.help.includes(s.name)) ?? parents.find((p) => base.length > 1 && p.help.includes(base));
    if (mention) return mention;
    // 마스터리 범위는 스킬이 많아 자리만으로 붙이지 않는다(섀도어 살의·다크 사이트가 암살 VI에 붙던 문제).
    if (range === 'mastery') return undefined;
    return [...parents].reverse().find((p) => Number(p.skillId) < Number(s.skillId)) ?? parents.find((p) => Number(p.skillId) > Number(s.skillId));
  };
  const parts: SixthPart[] = [];
  for (const parent of parents) {
    const members = rows.filter((s) => !parents.includes(s) && ownerOf(s) === parent);
    const groups = new Map<string, SkillSignal[]>();
    for (const m of members) groups.set(m.name + '|' + m.icon, [...(groups.get(m.name + '|' + m.icon) ?? []), m]);
    const out: PartMember[] = [];
    for (const group of groups.values()) {
      const g0 = group[0];
      const eligible = g0.icon !== parent.icon || (g0.name !== parent.name && full(g0));
      let shown: SkillSignal[] = [];
      let note: string | undefined;
      if (eligible) {
        shown = group.filter(full);
        if (!shown.length) shown = group.filter((s) => s.hasHelp).slice(0, 1);
        if (!shown.length) {
          shown = [g0];
          note = '설명 없음: 아이콘만 다름';
        }
      }
      for (const s of group) out.push({ skillId: s.skillId, skillName: s.name, show: shown.includes(s), ...(shown.includes(s) && note ? { note } : {}) });
    }
    out.sort((a, b) => Number(a.skillId) - Number(b.skillId));
    if (out.length || parent.invisible) parts.push({ parent: parent.skillId, parentName: parent.name, ...(parent.invisible ? { promoted: true } : {}), members: out });
  }
  return { parents, parts };
}

/**
 * 같은 이름 변형(사용자 규칙 2026-12-24): 같은 jobID에 이름이 같은 행이 여럿이고 더미가 아닐 때,
 * 보이는 첫 행(invisible False)을 부모로, 설명(ms_skillH desc · h)이 부모와 다른 행을 부속으로 둔다.
 * 소드 오브 버닝 소울 400011002: h가 다르고(일반 · 고정 상태가 바뀐다) 계산식도 다르다. 설명이 같으면 사본(목록 └).
 */
export function sameNameVariants(
  rows: RawSkill[],
  help: Map<string, RawHelp>,
  dummies: Set<string>,
  taken: Set<string>,
): { jobId: string; parent: RawSkill; variants: RawSkill[] }[] {
  const text = (r: RawSkill) => {
    const h = help.get(String(r.skillID));
    return JSON.stringify([h?.desc ?? '', h?.h ?? '']);
  };
  const groups = new Map<string, RawSkill[]>();
  for (const r of rows) {
    const name = (r.skillName ?? '').trim();
    if (!name || dummies.has(String(r.skillID))) continue;
    const key = String(r.jobID) + '|' + name;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const out: { jobId: string; parent: RawSkill; variants: RawSkill[] }[] = [];
  for (const group of groups.values()) {
    const parent = group.find((r) => String(r.invisible) !== 'True');
    if (!parent || group.length < 2) continue;
    const variants = group.filter((r) => r !== parent && !taken.has(String(r.skillID)) && text(r) !== text(parent));
    if (variants.length) out.push({ jobId: String(parent.jobID), parent, variants });
  }
  return out;
}

/**
 * 지속 공격 같은 파생 행(사용자 규칙 2026-12-24): 같은 이름 부속 후보에서 뺀다(목록에서는 └ 사본).
 * 부모 설명(h)에는 소비 · 재사용 대기시간이 있는데 이 행에는 없고, 「n초 동안 지속」 · 「일정 주기마다」 · 「n초 마다」 공격이다.
 * 호영 지진쇄 : 지 VI 164141025, 제로 윈드 커터 101120200.
 */
const COST = /(MP|HP|포스|에테르|PP)\s*#?\w*\s*(소비|소모)|재사용 대기시간/;
export function isDerivedAttack(parentHelp: string, help: string): boolean {
  return COST.test(parentHelp) && !COST.test(help) && /동안 지속|일정 주기마다|초 마다/.test(help);
}
