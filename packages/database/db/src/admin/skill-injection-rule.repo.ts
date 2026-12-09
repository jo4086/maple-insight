import { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';

/**
 * REQ002 0차 스킬 주입 규칙 repository.
 *
 * - 입력은 transaction을 열기 전에 모두 검증한다.
 * - lineage 키와 조건 키는 코드(`@maple/data-skill`)가 소유하므로 호출자가 vocabulary로 넘긴다.
 * - 저장은 expectedRevision이 현재 revision과 같을 때만 하고, 규칙·스킬·이력을 한 transaction으로 쓴다.
 */

export const SKILL_INJECTION_RULE_KINDS = ['commonZero', 'classZero', 'lineageZero', 'conditionalZero'] as const;
export type SkillInjectionRuleKind = (typeof SKILL_INJECTION_RULE_KINDS)[number];
export type SkillInjectionMatchBy = 'skillId' | 'skillName';

export type SkillInjectionRuleSkillInput = {
  matchBy: SkillInjectionMatchBy;
  skillId: string | null;
  skillName: string;
  jobId: string | null;
  note: string | null;
};

export type SkillInjectionRuleInput = {
  key: string;
  kind: SkillInjectionRuleKind;
  classes: string[];
  lineages: string[];
  condition: string | null;
  note: string | null;
  sortOrder: number;
  skills: SkillInjectionRuleSkillInput[];
};

export type SkillInjectionRuleSnapshot = SkillInjectionRuleInput & { active: boolean };

export type SkillInjectionRule = SkillInjectionRuleSnapshot & {
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};

export type SkillInjectionRuleVocabulary = {
  lineages: readonly string[];
  conditions: readonly string[];
};

export type SkillInjectionRuleRevisionAction = 'create' | 'update' | 'deactivate' | 'activate' | 'seed';

export type SkillInjectionRuleRevision = {
  ruleKey: string;
  revision: number;
  action: SkillInjectionRuleRevisionAction;
  before: SkillInjectionRuleSnapshot | null;
  after: SkillInjectionRuleSnapshot;
  reason: string | null;
  createdAt: Date;
};

export class SkillInjectionRuleConflictError extends Error {
  constructor(
    readonly key: string,
    readonly expectedRevision: number,
    readonly actualRevision: number,
  ) {
    super(`Skill injection rule ${key} revision is ${actualRevision}, expected ${expectedRevision}`);
    this.name = 'SkillInjectionRuleConflictError';
  }
}

const keyPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const numericIdPattern = /^[0-9]{1,10}$/;
const ruleFields = new Set(['key', 'kind', 'classes', 'lineages', 'condition', 'note', 'sortOrder', 'skills']);
const skillFields = new Set(['matchBy', 'skillId', 'skillName', 'jobId', 'note']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(key: string, message: string): never {
  throw new Error(`Skill injection rule ${key || '(unknown)'}: ${message}`);
}

function assertExactFields(value: Record<string, unknown>, fields: ReadonlySet<string>, key: string, subject: string): void {
  const keys = Object.keys(value);
  if (keys.length !== fields.size || keys.some((field) => !fields.has(field))) fail(key, `malformed ${subject} fields`);
}

function nullableText(value: unknown, key: string, field: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') fail(key, `${field} must be a string or null`);
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function requiredText(value: unknown, key: string, field: string): string {
  const text = nullableText(value, key, field);
  if (text === null) fail(key, `${field} is required`);
  return text;
}

function textList(value: unknown, key: string, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.trim() === '')) {
    fail(key, `${field} must be a list of non-empty strings`);
  }
  const items = (value as string[]).map((item) => item.trim());
  if (new Set(items).size !== items.length) fail(key, `${field} contains duplicates`);
  return items;
}

function validateSkill(value: unknown, key: string): SkillInjectionRuleSkillInput {
  if (!isRecord(value)) fail(key, 'skill must be an object');
  assertExactFields(value, skillFields, key, 'skill');
  const skillName = requiredText(value.skillName, key, 'skillName');
  const skillId = nullableText(value.skillId, key, 'skillId');
  const jobId = nullableText(value.jobId, key, 'jobId');
  const note = nullableText(value.note, key, 'note');
  if (jobId !== null && !numericIdPattern.test(jobId)) fail(key, `invalid jobId ${jobId}`);

  if (value.matchBy === 'skillId') {
    if (skillId === null || !numericIdPattern.test(skillId)) fail(key, `invalid skillId for ${skillName}`);
    return { matchBy: 'skillId', skillId, skillName, jobId, note };
  }
  if (value.matchBy === 'skillName') {
    if (skillId !== null || jobId !== null) fail(key, `name match ${skillName} must not have skillId or jobId`);
    return { matchBy: 'skillName', skillId: null, skillName, jobId: null, note };
  }
  fail(key, 'matchBy must be skillId or skillName');
}

/** 규칙 입력을 검증하고 정규화한다. 잘못된 입력은 DB에 닿기 전에 거부한다. */
export function validateSkillInjectionRuleInput(value: unknown, vocabulary: SkillInjectionRuleVocabulary): SkillInjectionRuleInput {
  if (!isRecord(value)) fail('', 'rule must be an object');
  const key = typeof value.key === 'string' ? value.key : '';
  assertExactFields(value, ruleFields, key, 'rule');
  if (!keyPattern.test(key)) fail(key, 'key must be kebab-case');
  if (!SKILL_INJECTION_RULE_KINDS.includes(value.kind as SkillInjectionRuleKind)) fail(key, 'unknown kind');
  const kind = value.kind as SkillInjectionRuleKind;
  const classes = textList(value.classes, key, 'classes');
  const lineages = textList(value.lineages, key, 'lineages');
  const condition = nullableText(value.condition, key, 'condition');
  const note = nullableText(value.note, key, 'note');
  if (!Number.isSafeInteger(value.sortOrder) || (value.sortOrder as number) < 0) fail(key, 'sortOrder must be a non-negative integer');

  const unknownLineage = lineages.find((lineage) => !vocabulary.lineages.includes(lineage));
  if (unknownLineage) fail(key, `unknown lineage ${unknownLineage}`);
  if (condition !== null && !vocabulary.conditions.includes(condition)) fail(key, `unknown condition ${condition}`);

  // 적용 대상은 classes 또는 lineages 중 하나 이상이면 된다. 상수의 cygnus-elemental은
  // lineageZero이면서 classes로 대상을 지정하고, 필터도 kind가 아니라 대상 목록만 본다.
  const hasTarget = classes.length + lineages.length > 0;
  const shapeOk =
    (kind === 'commonZero' && !hasTarget && condition === null) ||
    ((kind === 'classZero' || kind === 'lineageZero') && hasTarget && condition === null) ||
    (kind === 'conditionalZero' && condition !== null);
  if (!shapeOk) fail(key, `classes, lineages and condition do not match kind ${kind}`);

  if (!Array.isArray(value.skills) || value.skills.length === 0) fail(key, 'skills must be a non-empty list');
  const skills = value.skills.map((skill) => validateSkill(skill, key));
  const identities = skills.map((skill) => (skill.matchBy === 'skillId' ? `id:${skill.skillId}` : `name:${skill.skillName}`));
  if (new Set(identities).size !== identities.length) fail(key, 'skills contain duplicates');

  return { key, kind, classes, lineages, condition, note, sortOrder: value.sortOrder as number, skills };
}

const ruleInclude = { skills: { orderBy: { sortOrder: 'asc' } } } satisfies Prisma.SkillInjectionRuleInclude;
type RuleRow = Prisma.SkillInjectionRuleGetPayload<{ include: typeof ruleInclude }>;
type Tx = Prisma.TransactionClient;

function toRule(row: RuleRow): SkillInjectionRule {
  return {
    key: row.key,
    kind: row.kind as SkillInjectionRuleKind,
    classes: row.classes,
    lineages: row.lineages,
    condition: row.condition,
    note: row.note,
    sortOrder: row.sortOrder,
    active: row.active,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    skills: row.skills.map((skill) => ({
      matchBy: skill.matchBy as SkillInjectionMatchBy,
      skillId: skill.skillId,
      skillName: skill.skillName,
      jobId: skill.jobId,
      note: skill.note,
    })),
  };
}

function snapshotOf(rule: SkillInjectionRuleInput, active: boolean): SkillInjectionRuleSnapshot {
  return {
    key: rule.key,
    kind: rule.kind,
    classes: [...rule.classes],
    lineages: [...rule.lineages],
    condition: rule.condition,
    note: rule.note,
    sortOrder: rule.sortOrder,
    active,
    skills: rule.skills.map((skill) => ({ ...skill })),
  };
}

function sameSnapshot(left: SkillInjectionRuleSnapshot, right: SkillInjectionRuleSnapshot): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function ruleData(rule: SkillInjectionRuleInput) {
  return {
    kind: rule.kind,
    classes: rule.classes,
    lineages: rule.lineages,
    condition: rule.condition,
    note: rule.note,
    sortOrder: rule.sortOrder,
  };
}

function skillRows(ruleId: bigint, rule: SkillInjectionRuleInput): Prisma.SkillInjectionRuleSkillCreateManyInput[] {
  return rule.skills.map((skill, index) => ({ ruleId, ...skill, sortOrder: index }));
}

async function findRule(tx: Tx, key: string): Promise<RuleRow | null> {
  return tx.skillInjectionRule.findUnique({ where: { key }, include: ruleInclude });
}

async function createRule(tx: Tx, rule: SkillInjectionRuleInput, action: 'create' | 'seed', reason: string | null): Promise<SkillInjectionRule> {
  const created = await tx.skillInjectionRule.create({ data: { key: rule.key, ...ruleData(rule), revision: 1 } });
  await tx.skillInjectionRuleSkill.createMany({ data: skillRows(created.id, rule) });
  // before는 생략해 SQL NULL로 둔다. 번들된 Prisma.DbNull은 런타임 클래스와 달라 `{}`로 저장될 수 있다.
  await tx.skillInjectionRuleRevision.create({
    data: { ruleKey: rule.key, revision: 1, action, after: snapshotOf(rule, true), reason },
  });
  return toRule((await findRule(tx, rule.key))!);
}

/** revision이 같을 때만 revision을 올린다. 동시에 다른 저장이 끼어들면 0행이 바뀌어 충돌로 처리한다. */
async function bumpRevision(tx: Tx, current: RuleRow, data: Prisma.SkillInjectionRuleUpdateManyMutationInput): Promise<number> {
  const next = current.revision + 1;
  const { count } = await tx.skillInjectionRule.updateMany({
    where: { id: current.id, revision: current.revision },
    data: { ...data, revision: next },
  });
  if (count !== 1) {
    const latest = await tx.skillInjectionRule.findUnique({ where: { id: current.id }, select: { revision: true } });
    throw new SkillInjectionRuleConflictError(current.key, current.revision, latest?.revision ?? 0);
  }
  return next;
}

export async function listSkillInjectionRules(options: { includeInactive?: boolean } = {}): Promise<SkillInjectionRule[]> {
  const rows = await prisma.skillInjectionRule.findMany({
    where: options.includeInactive ? {} : { active: true },
    include: ruleInclude,
    orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
  });
  return rows.map(toRule);
}

export type SaveSkillInjectionRuleRequest = {
  rule: unknown;
  /** 새 규칙은 0, 기존 규칙은 조회한 revision */
  expectedRevision: number;
  reason?: string | null;
  vocabulary: SkillInjectionRuleVocabulary;
};

export async function saveSkillInjectionRule(request: SaveSkillInjectionRuleRequest): Promise<SkillInjectionRule> {
  const rule = validateSkillInjectionRuleInput(request.rule, request.vocabulary);
  if (!Number.isSafeInteger(request.expectedRevision) || request.expectedRevision < 0) fail(rule.key, 'expectedRevision must be a non-negative integer');
  const reason = request.reason?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const current = await findRule(tx, rule.key);
    const actual = current?.revision ?? 0;
    if (actual !== request.expectedRevision) throw new SkillInjectionRuleConflictError(rule.key, request.expectedRevision, actual);
    if (!current) return createRule(tx, rule, 'create', reason);

    const before = toRule(current);
    const after = snapshotOf(rule, current.active);
    if (sameSnapshot(snapshotOf(before, before.active), after)) return before;

    const revision = await bumpRevision(tx, current, ruleData(rule));
    await tx.skillInjectionRuleSkill.deleteMany({ where: { ruleId: current.id } });
    await tx.skillInjectionRuleSkill.createMany({ data: skillRows(current.id, rule) });
    await tx.skillInjectionRuleRevision.create({
      data: { ruleKey: rule.key, revision, action: 'update', before: snapshotOf(before, before.active), after, reason },
    });
    return toRule((await findRule(tx, rule.key))!);
  });
}

export type SetSkillInjectionRuleActiveRequest = {
  key: string;
  expectedRevision: number;
  active: boolean;
  reason?: string | null;
};

export async function setSkillInjectionRuleActive(request: SetSkillInjectionRuleActiveRequest): Promise<SkillInjectionRule> {
  const reason = request.reason?.trim() || null;
  return prisma.$transaction(async (tx) => {
    const current = await findRule(tx, request.key);
    if (!current) fail(request.key, 'rule does not exist');
    if (current.revision !== request.expectedRevision) throw new SkillInjectionRuleConflictError(request.key, request.expectedRevision, current.revision);
    const before = toRule(current);
    if (current.active === request.active) return before;

    const revision = await bumpRevision(tx, current, { active: request.active });
    await tx.skillInjectionRuleRevision.create({
      data: {
        ruleKey: request.key,
        revision,
        action: request.active ? 'activate' : 'deactivate',
        before: snapshotOf(before, before.active),
        after: snapshotOf(before, request.active),
        reason,
      },
    });
    return toRule((await findRule(tx, request.key))!);
  });
}

export async function listSkillInjectionRuleRevisions(key: string): Promise<SkillInjectionRuleRevision[]> {
  const rows = await prisma.skillInjectionRuleRevision.findMany({ where: { ruleKey: key }, orderBy: { revision: 'desc' } });
  return rows.map((row) => ({
    ruleKey: row.ruleKey,
    revision: row.revision,
    action: row.action as SkillInjectionRuleRevisionAction,
    before: row.before as SkillInjectionRuleSnapshot | null,
    after: row.after as SkillInjectionRuleSnapshot,
    reason: row.reason,
    createdAt: row.createdAt,
  }));
}

export type SeedSkillInjectionRulesResult = {
  inserted: string[];
  unchanged: string[];
  /** DB 값이 seed 원천과 다른 규칙. 덮어쓰지 않고 보고만 한다. */
  differing: string[];
};

/** 상수 원천을 key 기준으로 멱등 seed한다. 이미 있는 규칙은 덮어쓰지 않는다. */
export async function seedSkillInjectionRules(input: unknown, vocabulary: SkillInjectionRuleVocabulary): Promise<SeedSkillInjectionRulesResult> {
  if (!Array.isArray(input)) fail('', 'seed input must be a list');
  const rules = input.map((rule) => validateSkillInjectionRuleInput(rule, vocabulary));
  const keys = rules.map((rule) => rule.key);
  if (new Set(keys).size !== keys.length) fail('', 'seed input contains duplicate keys');

  return prisma.$transaction(async (tx) => {
    const result: SeedSkillInjectionRulesResult = { inserted: [], unchanged: [], differing: [] };
    for (const rule of rules) {
      const current = await findRule(tx, rule.key);
      if (!current) {
        await createRule(tx, rule, 'seed', null);
        result.inserted.push(rule.key);
        continue;
      }
      const existing = toRule(current);
      const same = sameSnapshot(snapshotOf(existing, true), snapshotOf(rule, true));
      (same ? result.unchanged : result.differing).push(rule.key);
    }
    return result;
  });
}

export type SkillInjectionRuleItemStatus = 'ok' | 'missing' | 'renamed' | 'jobMismatch';

export type SkillInjectionRuleItemValidation = SkillInjectionRuleSkillInput & {
  ruleKey: string;
  status: SkillInjectionRuleItemStatus;
  /** 그 버전에서 찾은 스킬. 이름 매칭은 같은 이름의 모든 스킬 */
  found: { skillId: string; skillName: string; jobId: string }[];
};

type GameSkillRef = { skillId: string; skillName: string; jobId: string };

/** 규칙 항목 하나를 버전 스킬과 대조한다. 저장을 막지 않는 경고용이다. */
export function classifySkillInjectionRuleItem(
  item: SkillInjectionRuleSkillInput,
  byId: ReadonlyMap<string, GameSkillRef>,
  byName: ReadonlyMap<string, GameSkillRef[]>,
): { status: SkillInjectionRuleItemStatus; found: GameSkillRef[] } {
  if (item.matchBy === 'skillName') {
    const found = byName.get(item.skillName) ?? [];
    return { status: found.length > 0 ? 'ok' : 'missing', found };
  }
  const skill = byId.get(item.skillId!);
  if (!skill) return { status: 'missing', found: [] };
  if (item.jobId !== null && skill.jobId !== item.jobId) return { status: 'jobMismatch', found: [skill] };
  if (skill.skillName !== item.skillName) return { status: 'renamed', found: [skill] };
  return { status: 'ok', found: [skill] };
}

/** 선택한 게임 데이터 버전에서 활성 규칙의 항목을 검증한다. 읽기 전용이다. */
export async function validateSkillInjectionRules(options: { version: string; includeInactive?: boolean }): Promise<SkillInjectionRuleItemValidation[]> {
  const rules = await listSkillInjectionRules({ includeInactive: options.includeInactive });
  const items = rules.flatMap((rule) => rule.skills.map((skill) => ({ ...skill, ruleKey: rule.key })));
  const skillIds = [...new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])))];
  const skillNames = [...new Set(items.filter((item) => item.matchBy === 'skillName').map((item) => item.skillName))];
  const select = { skillId: true, skillName: true, jobId: true } as const;
  const [idRows, nameRows] = await Promise.all([
    skillIds.length === 0 ? [] : prisma.gameSkill.findMany({ where: { version: options.version, skillId: { in: skillIds } }, select }),
    skillNames.length === 0 ? [] : prisma.gameSkill.findMany({ where: { version: options.version, skillName: { in: skillNames } }, select, orderBy: { skillId: 'asc' } }),
  ]);
  const byId = new Map(idRows.map((row) => [row.skillId, row]));
  const byName = new Map<string, GameSkillRef[]>();
  for (const row of nameRows) byName.set(row.skillName, [...(byName.get(row.skillName) ?? []), row]);
  return items.map((item) => ({ ...item, ...classifySkillInjectionRuleItem(item, byId, byName) }));
}
