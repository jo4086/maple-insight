/**
 * 버전 사이 스킬 변경(JSON)과 업데이트 공지 언급을 맞춰 본다(공지 기반 스킬 변경 2단계, 2026-12-26).
 *
 * - diffSkillTables: 이전 · 이번 버전의 ms_skill · ms_skillLevel · ms_skillCommon을 skillID로 맞춰 바뀐 스킬만 돌려준다.
 * - classifyPatch: 바뀐 스킬과 공지 언급(matchMentions 결과)을 맞춘다.
 *   · 확정: 공지에 있고 JSON도 바뀜
 *   · 공지 없는 변경: JSON만 바뀜(내부 사본 · 더미일 수 있다)
 *   · 공지에만 있음: 공지에 있지만 JSON 변경이 없음(설명만 바뀜 · 추출 누락 확인)
 *   · 못 맞춘 언급: skillID를 못 찾은 언급(효과 이름 · 스킬이 아닌 줄)
 * 순수 함수만 둔다(파일 · 네트워크 · DB 없음).
 */
import type { MentionMatch, NoticeChange } from './notice-skills';

type Id = string | number;
export type SkillTableRow = {
  jobID: Id;
  skillID: Id;
  skillName: string;
  skillDesc?: string;
  maxLevel?: Id;
  invisible?: string;
};
export type SkillLevelRow = { skillID: Id; level: Id; levelDesc: string };
export type SkillCommonRow = { skillID: Id; commonName: string; commonValue: string };
export type SkillTables = { skills: SkillTableRow[]; levels: SkillLevelRow[]; commons: SkillCommonRow[] };

export type SkillSnapshot = {
  skillId: string;
  jobId: string;
  name: string;
  desc: string;
  invisible: boolean;
  /** 마스터 레벨(없으면 가장 높은 레벨) */
  level: string | null;
  /** 그 레벨의 설명 */
  levelDesc: string | null;
};
export type SkillPart = 'name' | 'desc' | 'level' | 'common';
export type CommonChange = { name: string; before: string | null; after: string | null };
export type SkillChange = {
  skillId: string;
  kind: 'added' | 'removed' | 'changed';
  parts: SkillPart[];
  before: SkillSnapshot | null;
  after: SkillSnapshot | null;
  /** 바뀐 공식 값(ms_skillCommon) */
  commons: CommonChange[];
};

type Indexed = { snapshot: SkillSnapshot; levelKey: string; commons: Map<string, string> };

function index({ skills, levels, commons }: SkillTables): Map<string, Indexed> {
  const levelsBy = new Map<string, SkillLevelRow[]>();
  for (const row of levels) {
    const id = String(row.skillID);
    const list = levelsBy.get(id);
    if (list) list.push(row);
    else levelsBy.set(id, [row]);
  }
  const commonsBy = new Map<string, Map<string, string>>();
  for (const row of commons) {
    const id = String(row.skillID);
    const map = commonsBy.get(id) ?? new Map<string, string>();
    map.set(row.commonName, String(row.commonValue));
    commonsBy.set(id, map);
  }
  const result = new Map<string, Indexed>();
  for (const row of skills) {
    const id = String(row.skillID);
    const rows = (levelsBy.get(id) ?? []).slice().sort((a, b) => Number(a.level) - Number(b.level));
    const max = row.maxLevel !== undefined && row.maxLevel !== '' ? String(row.maxLevel) : null;
    const shown = rows.find((r) => String(r.level) === max) ?? rows[rows.length - 1];
    result.set(id, {
      snapshot: {
        skillId: id,
        jobId: String(row.jobID),
        name: row.skillName.trim(),
        desc: row.skillDesc ?? '',
        invisible: row.invisible === 'True',
        level: shown ? String(shown.level) : max,
        levelDesc: shown?.levelDesc ?? null,
      },
      levelKey: rows.map((r) => `${r.level}\u0000${r.levelDesc}`).join('\u0001'),
      commons: commonsBy.get(id) ?? new Map(),
    });
  }
  return result;
}

function commonChanges(before: Map<string, string>, after: Map<string, string>): CommonChange[] {
  const names = [...new Set([...before.keys(), ...after.keys()])].sort();
  return names
    .filter((name) => before.get(name) !== after.get(name))
    .map((name) => ({ name, before: before.get(name) ?? null, after: after.get(name) ?? null }));
}

/** 바뀐 스킬만(skillID 순). 추가 · 삭제 스킬은 parts가 비어 있다. */
export function diffSkillTables(previous: SkillTables, current: SkillTables): SkillChange[] {
  const old = index(previous);
  const now = index(current);
  const ids = [...new Set([...old.keys(), ...now.keys()])].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  const changes: SkillChange[] = [];
  for (const id of ids) {
    const a = old.get(id);
    const b = now.get(id);
    if (!a && b) changes.push({ skillId: id, kind: 'added', parts: [], before: null, after: b.snapshot, commons: commonChanges(new Map(), b.commons) });
    else if (a && !b) changes.push({ skillId: id, kind: 'removed', parts: [], before: a.snapshot, after: null, commons: [] });
    else if (a && b) {
      const commons = commonChanges(a.commons, b.commons);
      const parts: SkillPart[] = [];
      if (a.snapshot.name !== b.snapshot.name) parts.push('name');
      if (a.snapshot.desc !== b.snapshot.desc) parts.push('desc');
      if (a.levelKey !== b.levelKey) parts.push('level');
      if (commons.length) parts.push('common');
      if (parts.length) changes.push({ skillId: id, kind: 'changed', parts, before: a.snapshot, after: b.snapshot, commons });
    }
  }
  return changes;
}

export type PatchMention = { noticeId: number; job: string | null; heading: string | null; name: string; changes: NoticeChange[] };
export type PatchEntry = { skillId: string; change: SkillChange | null; mentions: PatchMention[] };
export type PatchClassification = {
  confirmed: PatchEntry[];
  unannounced: SkillChange[];
  noticeOnly: PatchEntry[];
  unmatched: (PatchMention & { status: MentionMatch['status'] })[];
};

const toMention = (m: MentionMatch & { noticeId: number }): PatchMention => ({
  noticeId: m.noticeId,
  job: m.job,
  heading: m.heading,
  name: m.name,
  changes: m.changes,
});

/**
 * 바뀐 스킬과 공지 언급을 맞춘다.
 * - 언급의 skillID(matched · ambiguous)가 바뀐 스킬이면 확정, 아니면 공지에만 있음.
 * - 이번 버전에 없는 언급(previous)은 같은 이름으로 삭제된 스킬과 맞춘다(이름 변경 · 삭제).
 * - 한 언급이 여러 skillID(4차 · 강화 사본 등)에 맞으면 바뀐 것은 모두 확정으로 둔다.
 */
export function classifyPatch(changes: SkillChange[], matches: (MentionMatch & { noticeId: number })[]): PatchClassification {
  const changed = new Map(changes.map((c) => [c.skillId, c]));
  const removedByName = new Map<string, SkillChange[]>();
  for (const c of changes)
    if (c.kind === 'removed' && c.before) removedByName.set(c.before.name, [...(removedByName.get(c.before.name) ?? []), c]);
  const confirmed = new Map<string, PatchEntry>();
  const noticeOnly = new Map<string, PatchEntry>();
  const unmatched: PatchClassification['unmatched'] = [];
  const add = (target: Map<string, PatchEntry>, skillId: string, change: SkillChange | null, mention: PatchMention) => {
    const entry = target.get(skillId) ?? { skillId, change, mentions: [] };
    if (!entry.mentions.some((m) => m.noticeId === mention.noticeId && m.name === mention.name && m.job === mention.job)) entry.mentions.push(mention);
    target.set(skillId, entry);
  };
  for (const match of matches) {
    const mention = toMention(match);
    if (match.status === 'previous') {
      const removed = removedByName.get(match.name) ?? [];
      if (removed.length) for (const c of removed) add(confirmed, c.skillId, c, mention);
      else unmatched.push({ ...mention, status: match.status });
      continue;
    }
    if (!match.skillIds.length) {
      unmatched.push({ ...mention, status: match.status });
      continue;
    }
    const hits = match.skillIds.filter((id) => changed.has(id));
    if (hits.length) for (const id of hits) add(confirmed, id, changed.get(id)!, mention);
    else for (const id of match.skillIds) add(noticeOnly, id, null, mention);
  }
  for (const id of confirmed.keys()) noticeOnly.delete(id);
  const byId = (a: PatchEntry, b: PatchEntry) => Number(a.skillId) - Number(b.skillId);
  return {
    confirmed: [...confirmed.values()].sort(byId),
    unannounced: changes.filter((c) => !confirmed.has(c.skillId)),
    noticeOnly: [...noticeOnly.values()].sort(byId),
    unmatched,
  };
}
