import { isDeepStrictEqual } from 'node:util';

import { addJobClassWeaponTypeInTransaction, type JobClassWeaponTypeInput } from './seed-weapon-types.repo';

import { Prisma } from '@/generated/prisma';
import { prisma } from '@/lib/prisma';
import { WEAPON_CLASS_GROUP_KEYS } from '@/repositories/weapon-type-availability';

const stages = [0, 1, 1.5, 2, 2.5, 3, 4, 6] as const;
const stats = ['STR', 'DEX', 'INT', 'LUK', 'HP'];
const catalogKeyPattern = /^[a-z]+(-[a-z]+)*$/;
const classKeyPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const appKeyPattern = /^app-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Tx = Prisma.TransactionClient;
type Advancement = { jobId: string; stage: (typeof stages)[number] };
type WeaponSlot = 'primary' | 'secondary';
type WeaponLink = { slot: WeaponSlot; sortOrder: number };
type WeaponInput = WeaponLink & ({ weaponTypeId: bigint } | { pendingKey: string });

export type JobClassInput = {
  key: string;
  source: 'taxonomy' | 'app';
  displayName: string;
  englishName: string | null;
  classGroupKeys: string[];
  affiliationKey: string | null;
  raceKey: string | null;
  mainStats: string[];
  subStats: string[];
  advancements: Advancement[];
  weapons: WeaponInput[];
};

export type JobClassCatalogInput = { key: string; label: string; sortOrder: number };

type SaveInput = { jobClass: JobClassInput; expectedRevision: number; reason?: string };
type DeactivationInput = { key: string; expectedRevision: number; reason?: string };
export type JobClassChanges = {
  keyChanges?: { from: string; to: string; expectedRevision: number; reason?: string }[];
  confirmations?: (DeactivationInput & { confirmed: boolean })[];
  deactivations?: DeactivationInput[];
  weaponTypes?: { key: string; weaponType: JobClassWeaponTypeInput }[];
  affiliations?: JobClassCatalogInput[];
  races?: JobClassCatalogInput[];
  classes: SaveInput[];
};

export class JobClassConflictError extends Error {
  constructor(
    readonly key: string,
    readonly expectedRevision: number,
    readonly actualRevision: number,
  ) {
    super(`Job class ${key} revision is ${actualRevision}, expected ${expectedRevision}`);
    this.name = 'JobClassConflictError';
  }
}

type ConfirmationInput = Pick<JobClassInput, 'key' | 'displayName' | 'englishName' | 'classGroupKeys' | 'affiliationKey' | 'mainStats'> & {
  advancements: readonly { jobId: string; stage: number }[];
};
type ConfirmationField = keyof Omit<ConfirmationInput, 'advancements'> | 'stage4JobId';

export function getJobClassConfirmationMissing(input: ConfirmationInput): ConfirmationField[] {
  const missing: ConfirmationField[] = [];
  if (!input.displayName.trim()) missing.push('displayName');
  if (!input.englishName?.trim()) missing.push('englishName');
  if (!classKeyPattern.test(input.key) || appKeyPattern.test(input.key)) missing.push('key');
  if (!input.advancements.some(({ stage, jobId }) => stage === 4 && /^[0-9]+$/.test(jobId))) missing.push('stage4JobId');
  if (!input.classGroupKeys.length) missing.push('classGroupKeys');
  if (!input.affiliationKey?.trim()) missing.push('affiliationKey');
  if (!input.mainStats.length) missing.push('mainStats');
  return missing;
}

export class JobClassConfirmationError extends Error {
  constructor(
    readonly key: string,
    readonly missing: ConfirmationField[],
  ) {
    super(`Job class ${key} cannot be confirmed: missing ${missing.join(', ')}`);
    this.name = 'JobClassConfirmationError';
  }
}

export class JobClassAlreadyClassifiedError extends Error {
  constructor(
    readonly jobId: string,
    readonly classKey: string,
    readonly existingClassKey: string,
  ) {
    super(`already-classified: job ID ${jobId} is linked to ${existingClassKey} and cannot be attached to ${classKey}`);
    this.name = 'JobClassAlreadyClassifiedError';
  }
}

// Both metadata writers take the same transaction-scoped lock before reading ownership.
// READ COMMITTED lets a writer that waited for the lock see the previous writer's changes.
async function lockJobClassAdvancements(tx: Tx): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(1968599473, 3603)`;
}

async function assertAdvancementsAvailable(tx: Tx, classId: bigint, classKey: string, source: JobClassInput['source'], advancements: Advancement[]): Promise<void> {
  if (!advancements.length) return;
  const conflict = await tx.jobClassAdvancement.findFirst({
    where: {
      classId: { not: classId },
      jobId: { in: advancements.map(({ jobId }) => jobId) },
      ...(source === 'taxonomy' ? { jobClass: { source: 'app' } } : {}),
    },
    orderBy: [{ jobId: 'asc' }, { classId: 'asc' }],
    select: { jobId: true, jobClass: { select: { key: true } } },
  });
  if (conflict) throw new JobClassAlreadyClassifiedError(conflict.jobId, classKey, conflict.jobClass.key);
}

function assertUnique<T>(values: readonly T[], field: string): void {
  if (new Set(values).size !== values.length) throw new Error(`Duplicate ${field}`);
}

function isNonnegativeInt(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function validateCatalog(input: JobClassCatalogInput): JobClassCatalogInput {
  if (!catalogKeyPattern.test(input.key) || !input.label.trim() || !isNonnegativeInt(input.sortOrder)) {
    throw new Error(`Invalid job class catalog entry: ${input.key}`);
  }
  return { key: input.key, label: input.label.trim(), sortOrder: input.sortOrder };
}

export function validateJobClassInput(input: JobClassInput): JobClassInput {
  const { key, source, displayName, englishName, classGroupKeys, affiliationKey, raceKey, mainStats, subStats, advancements, weapons } = input;
  const validKey = (source === 'app' || source === 'taxonomy') && classKeyPattern.test(key);
  if (!validKey) throw new Error(`Invalid job class source or key: ${key}`);
  if (!displayName.trim()) throw new Error(`Job class ${key} requires a display name`);
  if (!Array.isArray(classGroupKeys) || [...classGroupKeys].some((key) => !WEAPON_CLASS_GROUP_KEYS.some((group) => group === key))) {
    throw new Error(`Invalid class group for ${key}`);
  }
  assertUnique(classGroupKeys, `class groups for ${key}`);
  if ([affiliationKey, raceKey].some((value) => value !== null && !catalogKeyPattern.test(value))) {
    throw new Error(`Invalid affiliation or race key for ${key}`);
  }
  for (const values of [mainStats, subStats]) {
    if (values.some((value) => !stats.includes(value))) throw new Error(`Invalid stats for ${key}`);
    assertUnique(values, `stats for ${key}`);
  }
  for (const { jobId, stage } of advancements) {
    if (typeof jobId !== 'string' || !/^[0-9]+$/.test(jobId) || !stages.includes(stage)) {
      throw new Error(`Invalid advancement for ${key}: ${jobId}/${stage}`);
    }
  }
  assertUnique(
    advancements.map(({ jobId }) => jobId),
    `job IDs for ${key}`,
  );
  assertUnique(
    advancements.map(({ stage }) => stage),
    `stages for ${key}`,
  );
  for (const link of weapons) {
    const validReference = 'pendingKey' in link ? Boolean(link.pendingKey.trim()) && !('weaponTypeId' in link) : typeof link.weaponTypeId === 'bigint' && link.weaponTypeId > 0n;
    if (!validReference || !['primary', 'secondary'].includes(link.slot) || !isNonnegativeInt(link.sortOrder)) {
      throw new Error(`Invalid weapon link for ${key}`);
    }
  }
  return {
    key,
    source,
    displayName: displayName.trim(),
    englishName: englishName?.trim() || null,
    classGroupKeys,
    affiliationKey,
    raceKey,
    mainStats,
    subStats,
    advancements: [...advancements].sort((a, b) => a.stage - b.stage),
    weapons,
  };
}

const classInclude = {
  advancements: { orderBy: { stage: 'asc' } },
  weapons: { orderBy: [{ sortOrder: 'asc' }, { weaponTypeId: 'asc' }], include: { weaponType: true } },
} satisfies Prisma.JobClassInclude;

type ClassRow = Prisma.JobClassGetPayload<{ include: typeof classInclude }>;
type ResolvedWeapon = WeaponLink & { weaponTypeId: bigint };
type ClassData = Omit<JobClassInput, 'advancements' | 'weapons'>;

function classData(row: ClassData): ClassData {
  const { key, source, displayName, englishName, classGroupKeys, affiliationKey, raceKey, mainStats, subStats } = row;
  return { key, source, displayName, englishName, classGroupKeys, affiliationKey, raceKey, mainStats, subStats };
}

function snapshot(data: ClassData, active: boolean, confirmed: boolean, advancements: Advancement[], weapons: ResolvedWeapon[]) {
  return {
    ...classData(data),
    active,
    confirmed,
    advancements,
    weapons: weapons.map(({ weaponTypeId, slot, sortOrder }) => ({ weaponTypeId: weaponTypeId.toString(), slot, sortOrder })),
  };
}

function snapshotOf(row: ClassRow) {
  return snapshot(
    row as ClassRow & ClassData,
    row.active,
    row.confirmedAt != null,
    row.advancements.map(({ jobId, stage }) => ({ jobId, stage: stage.toNumber() as Advancement['stage'] })),
    row.weapons.map(({ weaponTypeId, slot, sortOrder }) => ({ weaponTypeId, slot: slot as WeaponSlot, sortOrder })),
  );
}

function findClass(tx: Tx, key: string) {
  return tx.jobClass.findUnique({ where: { key }, include: classInclude });
}

export function listJobClasses({ includeInactive = false } = {}) {
  return prisma.jobClass.findMany({ where: includeInactive ? {} : { active: true }, orderBy: { key: 'asc' }, include: classInclude });
}

export function listJobAffiliations() {
  return prisma.jobAffiliation.findMany({ orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }] });
}

export function listJobRaces() {
  return prisma.jobRace.findMany({ orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }] });
}

export function listJobClassWeaponOptions() {
  return prisma.weaponType.findMany({
    select: { id: true, category: true, part: true, normalizedPart: true, classGroupKeys: true, allowedJobIds: true, handType: true, weaponConstant: true },
    orderBy: [{ category: 'asc' }, { part: 'asc' }, { id: 'asc' }],
  });
}

export function listJobClassRevisions(classKey: string) {
  return prisma.jobClassRevision.findMany({ where: { classKey }, orderBy: { revision: 'desc' } });
}

export function addJobAffiliation(input: JobClassCatalogInput) {
  return prisma.jobAffiliation.create({ data: { ...validateCatalog(input), source: 'app' } });
}

export function addJobRace(input: JobClassCatalogInput) {
  return prisma.jobRace.create({ data: { ...validateCatalog(input), source: 'app' } });
}

export function addJobClassWeaponType(input: JobClassWeaponTypeInput) {
  return prisma.$transaction((tx) => addJobClassWeaponTypeInTransaction(tx, input));
}

async function resolveWeapons(tx: Tx, links: WeaponInput[], pending: ReadonlyMap<string, bigint>): Promise<ResolvedWeapon[]> {
  const resolved = links.map(({ slot, sortOrder, ...reference }) => {
    const weaponTypeId = 'pendingKey' in reference ? pending.get(reference.pendingKey) : reference.weaponTypeId;
    if (weaponTypeId === undefined) throw new Error(`Unknown pending weapon: ${'pendingKey' in reference ? reference.pendingKey : ''}`);
    return { weaponTypeId, slot, sortOrder };
  });
  const ids = resolved.map(({ weaponTypeId }) => weaponTypeId);
  assertUnique(ids, 'weapon types for class');
  if (!ids.length) return [];
  const rows = await tx.weaponType.findMany({ where: { id: { in: ids } }, select: { id: true, category: true } });
  const categories = new Map(rows.map(({ id, category }) => [id, category]));
  for (const { weaponTypeId, slot } of resolved) {
    const category = categories.get(weaponTypeId);
    if (!category) throw new Error(`Unknown weapon type: ${weaponTypeId}`);
    if (category !== (slot === 'primary' ? 'weapon' : 'subWeapon')) {
      throw new Error(`Weapon type ${weaponTypeId} category does not match slot ${slot}`);
    }
  }
  return resolved.sort((a, b) => a.sortOrder - b.sortOrder || (a.weaponTypeId < b.weaponTypeId ? -1 : 1));
}

function assertRevision(key: string, expected: number, row: { revision: number } | null): void {
  const actual = row?.revision ?? 0;
  if (actual !== expected) throw new JobClassConflictError(key, expected, actual);
}

async function updateClass(tx: Tx, key: string, expectedRevision: number, data: Prisma.JobClassUncheckedUpdateManyInput): Promise<void> {
  const { count } = await tx.jobClass.updateMany({
    where: { key, revision: expectedRevision },
    data: { ...data, revision: { increment: 1 } },
  });
  if (!count) {
    const row = await tx.jobClass.findUnique({ where: { key }, select: { revision: true } });
    throw new JobClassConflictError(key, expectedRevision, row?.revision ?? 0);
  }
}

async function replaceChildren(tx: Tx, classId: bigint, advancements: Advancement[], weapons: ResolvedWeapon[]) {
  if (advancements.length) await tx.jobClassAdvancement.createMany({ data: advancements.map((row) => ({ classId, ...row })) });
  if (weapons.length) await tx.jobClassWeapon.createMany({ data: weapons.map((row) => ({ classId, ...row })) });
}

export async function applyJobClassChanges(batch: JobClassChanges) {
  const changes = batch.classes.map(({ jobClass, expectedRevision, reason }) => {
    if (!isNonnegativeInt(expectedRevision)) throw new Error(`Invalid expected revision: ${expectedRevision}`);
    return { jobClass: validateJobClassInput(jobClass), expectedRevision, reason };
  });
  const keyChanges = batch.keyChanges ?? [];
  const confirmations = batch.confirmations ?? [];
  const deactivations = batch.deactivations ?? [];
  for (const { to, from } of keyChanges) {
    if (!classKeyPattern.test(to) || from === to) throw new Error(`Invalid new job class key: ${to}`);
  }
  for (const { expectedRevision } of [...keyChanges, ...confirmations, ...deactivations]) {
    if (!isNonnegativeInt(expectedRevision)) throw new Error(`Invalid expected revision: ${expectedRevision}`);
  }
  const updatedKeys = changes.map(({ jobClass }) => jobClass.key);
  const confirmedKeys = confirmations.map(({ key }) => key);
  const deactivatedKeys = deactivations.map(({ key }) => key);
  assertUnique(keyChanges.map(({ from }) => from), 'original job class keys');
  assertUnique(keyChanges.map(({ to }) => to), 'new job class keys');
  assertUnique(updatedKeys, 'job class keys');
  assertUnique(confirmedKeys, 'confirmation keys');
  assertUnique(deactivatedKeys, 'deactivation keys');
  const keys = [...new Set([...updatedKeys, ...confirmedKeys, ...deactivatedKeys])];
  assertUnique(batch.weaponTypes?.map(({ key }) => key) ?? [], 'pending weapon keys');
  const affiliations = batch.affiliations?.map(validateCatalog) ?? [];
  const races = batch.races?.map(validateCatalog) ?? [];

  return prisma.$transaction(
    async (tx) => {
      if (keys.length || keyChanges.length) await lockJobClassAdvancements(tx);
      const pending = new Map<string, bigint>();
      for (const { key, weaponType } of batch.weaponTypes ?? []) {
        if (!key.trim()) throw new Error('Pending weapon key is required');
        const { id } = await addJobClassWeaponTypeInTransaction(tx, weaponType);
        pending.set(key, id);
      }
      if (affiliations.length) await tx.jobAffiliation.createMany({ data: affiliations.map((row) => ({ ...row, source: 'app' })) });
      if (races.length) await tx.jobRace.createMany({ data: races.map((row) => ({ ...row, source: 'app' })) });

      // Each operation uses the revision the caller saw before the batch.
      const originalRevisions = new Map<string, number>();
      const renamedKeys = new Set<string>();
      const checkRevision = (key: string, expected: number, current: ClassRow | null) =>
        assertRevision(key, expected, { revision: originalRevisions.get(key) ?? current?.revision ?? 0 });

      for (const { from, to, expectedRevision, reason } of keyChanges) {
        const current = await findClass(tx, from);
        checkRevision(from, expectedRevision, current);
        if (!current || current.source !== 'app' || current.confirmedAt != null) {
          throw new Error(`Only unconfirmed app job classes can be renamed: ${from}`);
        }
        if (await findClass(tx, to)) throw new Error(`Duplicate job class key: ${to}`);
        await updateClass(tx, from, current.revision, { key: to });
        await tx.jobClassRevision.updateMany({ where: { classKey: from }, data: { classKey: to } });
        const before = snapshotOf(current);
        await tx.jobClassRevision.create({
          data: { classKey: to, revision: current.revision + 1, action: 'rename', before, after: { ...before, key: to }, reason },
        });
        originalRevisions.delete(from);
        originalRevisions.set(to, expectedRevision);
        renamedKeys.delete(from);
        renamedKeys.add(to);
      }

      const writes = [];
      for (const { jobClass, expectedRevision, reason } of changes) {
        const { key } = jobClass;
        const current = await findClass(tx, key);
        checkRevision(key, expectedRevision, current);
        if (current && current.source !== jobClass.source) {
          throw new Error(`Job class source cannot be changed: ${key}`);
        }
        const before = current && snapshotOf(current);
        const weapons = await resolveWeapons(tx, jobClass.weapons, pending);
        const confirmedAt = current?.confirmedAt ?? (jobClass.source === 'taxonomy' ? new Date() : null);
        const after = snapshot(jobClass, current?.active ?? true, confirmedAt !== null, jobClass.advancements, weapons);
        if (isDeepStrictEqual(before, after)) continue;

        let id: bigint;
        if (current) {
          await updateClass(tx, key, current.revision, { ...classData(jobClass), confirmedAt });
          id = current.id;
        } else {
          // Skip concurrent inserts without aborting the transaction, then report their revision.
          const [created] = await tx.jobClass.createManyAndReturn({ data: [{ ...classData(jobClass), confirmedAt }], skipDuplicates: true });
          if (!created) {
            const concurrent = await tx.jobClass.findUnique({ where: { key }, select: { revision: true } });
            throw new JobClassConflictError(key, expectedRevision, concurrent?.revision ?? 0);
          }
          id = created.id;
        }
        originalRevisions.set(key, expectedRevision);
        writes.push({ id, key, source: jobClass.source, before, after, advancements: jobClass.advancements, weapons, revision: (current?.revision ?? 0) + 1, reason });
      }

      const ids = writes.filter(({ before }) => before !== null).map(({ id }) => id);
      if (ids.length) {
        await tx.jobClassAdvancement.deleteMany({ where: { classId: { in: ids } } });
        await tx.jobClassWeapon.deleteMany({ where: { classId: { in: ids } } });
      }
      for (const { id, key, source, advancements, weapons } of writes) {
        await assertAdvancementsAvailable(tx, id, key, source, advancements);
        await replaceChildren(tx, id, advancements, weapons);
      }
      for (const { key, before, after, revision, reason } of writes) {
        await tx.jobClassRevision.create({
          data: { classKey: key, revision, action: before ? 'update' : 'create', ...(before ? { before } : {}), after, reason },
        });
      }
      for (const { key, confirmed, expectedRevision, reason } of confirmations) {
        const current = await findClass(tx, key);
        checkRevision(key, expectedRevision, current);
        if (!current) throw new Error(`Unknown job class: ${key}`);
        if (!confirmed && current.source !== 'app') {
          throw new Error(`Only app job classes can be unconfirmed: ${key}`);
        }
        const before = snapshotOf(current);
        if (confirmed) {
          const missing = getJobClassConfirmationMissing(before);
          if (missing.length) throw new JobClassConfirmationError(key, missing);
        }
        const confirmedAt = confirmed ? (current.confirmedAt ?? new Date()) : null;
        await updateClass(tx, key, current.revision, { confirmedAt });
        originalRevisions.set(key, expectedRevision);
        await tx.jobClassRevision.create({
          data: {
            classKey: key,
            revision: current.revision + 1,
            action: confirmed ? 'confirm' : 'unconfirm',
            before,
            after: { ...before, confirmed },
            reason,
          },
        });
      }
      for (const { key, expectedRevision, reason } of deactivations) {
        const current = await findClass(tx, key);
        checkRevision(key, expectedRevision, current);
        if (!current || current.source !== 'app' || current.confirmedAt != null || expectedRevision === 0) {
          throw new Error(`Only existing unconfirmed app job classes can be deactivated: ${key}`);
        }
        if (!current.active) continue;
        await updateClass(tx, key, current.revision, { active: false });
        const before = snapshotOf(current);
        await tx.jobClassRevision.create({
          data: { classKey: key, revision: current.revision + 1, action: 'deactivate', before, after: { ...before, active: false }, reason },
        });
      }
      return Promise.all([...new Set([...keys, ...renamedKeys])].map((key) => tx.jobClass.findUniqueOrThrow({ where: { key }, include: classInclude })));
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 30_000 },
  );
}

export async function saveJobClass(input: SaveInput) {
  const [row] = await applyJobClassChanges({ classes: [input] });
  return row;
}

export async function deactivateJobClass(input: DeactivationInput) {
  const [row] = await applyJobClassChanges({ classes: [], deactivations: [input] });
  return row;
}

type SeedWeapon = { classKey: string; part: string; slot: WeaponSlot };

export type JobClassSeedInput = {
  affiliations: JobClassCatalogInput[];
  races: JobClassCatalogInput[];
  classes: Omit<JobClassInput, 'weapons'>[];
  weapons: SeedWeapon[];
};

function emptySeedResult() {
  return { inserted: [] as string[], unchanged: [] as string[], differing: [] as string[] };
}

type CatalogData = JobClassCatalogInput & { source: string };
type CatalogDelegate = {
  createMany(args: { data: CatalogData; skipDuplicates: true }): PromiseLike<{ count: number }>;
  findUnique(args: { where: { key: string }; select: { key: true; label: true; sortOrder: true; source: true } }): PromiseLike<CatalogData | null>;
};

async function seedCatalog(catalog: CatalogDelegate, inputs: JobClassCatalogInput[]) {
  const result = emptySeedResult();
  const keys = new Set<string>();
  for (const row of inputs) {
    const data = { ...row, source: 'package' };
    const { count } = await catalog.createMany({ data, skipDuplicates: true });
    if (count) {
      keys.add(row.key);
      result.inserted.push(row.key);
      continue;
    }
    const existing = await catalog.findUnique({ where: { key: row.key }, select: { key: true, label: true, sortOrder: true, source: true } });
    if (existing) keys.add(row.key);
    (isDeepStrictEqual(existing, data) ? result.unchanged : result.differing).push(row.key);
  }
  return { result, keys };
}

export async function seedJobClasses(input: JobClassSeedInput) {
  const classes = input.classes.map((jobClass) => validateJobClassInput({ ...jobClass, weapons: [] }));
  const affiliations = input.affiliations.map(validateCatalog);
  const races = input.races.map(validateCatalog);
  assertUnique(
    classes.map(({ key }) => key),
    'job class seed keys',
  );
  if (classes.some(({ source }) => source !== 'taxonomy')) throw new Error('Job class seed requires taxonomy classes');

  return prisma.$transaction(
    async (tx) => {
      if (classes.length) await lockJobClassAdvancements(tx);
      const affiliationSeed = await seedCatalog(tx.jobAffiliation, affiliations);
      const raceSeed = await seedCatalog(tx.jobRace, races);
      const result = emptySeedResult();
      const unmatchedWeapons: SeedWeapon[] = [];
      const classKeys = new Set(classes.map(({ key }) => key));
      const links = new Map<string, ResolvedWeapon[]>();
      const rows = input.weapons.length
        ? await tx.weaponType.findMany({
            where: {
              OR: input.weapons.map(({ part, slot }) => ({
                normalizedPart: part.replace(/\s+/g, ''),
                category: slot === 'primary' ? 'weapon' : 'subWeapon',
              })),
            },
          })
        : [];
      const weaponsByPart = new Map(rows.map((row) => [`${row.category}/${row.normalizedPart}`, row]));
      for (const link of input.weapons) {
        const category = link.slot === 'primary' ? 'weapon' : 'subWeapon';
        const weapon = weaponsByPart.get(`${category}/${link.part.replace(/\s+/g, '')}`);
        if (!weapon || !classKeys.has(link.classKey)) {
          unmatchedWeapons.push(link);
          continue;
        }
        const list = links.get(link.classKey) ?? [];
        assertUnique([...list.map(({ weaponTypeId }) => weaponTypeId), weapon.id], `weapons for ${link.classKey}`);
        list.push({ weaponTypeId: weapon.id, slot: link.slot, sortOrder: list.length });
        links.set(link.classKey, list);
      }

      const appAdvancementOwners = new Map(
        (
          await tx.jobClassAdvancement.findMany({
            where: { jobClass: { source: 'app' }, jobId: { in: classes.flatMap(({ advancements }) => advancements.map(({ jobId }) => jobId)) } },
            select: { jobId: true, jobClass: { select: { key: true } } },
          })
        ).map(({ jobId, jobClass }) => [jobId, jobClass.key]),
      );

      const advancementConflicts: { jobId: string; classKey: string; existingClassKey: string }[] = [];
      for (const jobClass of classes) {
        const { key, affiliationKey, raceKey, advancements } = jobClass;
        const weapons = links.get(key) ?? [];
        const after = snapshot(jobClass, true, true, advancements, weapons);
        const existing = await findClass(tx, key);
        if (existing) {
          (isDeepStrictEqual(snapshotOf(existing), after) ? result.unchanged : result.differing).push(key);
          continue;
        }
        const conflicts = advancements.flatMap(({ jobId }) => {
          const existingClassKey = appAdvancementOwners.get(jobId);
          return existingClassKey ? [{ jobId, classKey: key, existingClassKey }] : [];
        });
        advancementConflicts.push(...conflicts);
        if (conflicts.length || (affiliationKey && !affiliationSeed.keys.has(affiliationKey)) || (raceKey && !raceSeed.keys.has(raceKey))) {
          result.differing.push(key);
          continue;
        }
        const created = await tx.jobClass.create({ data: { ...classData(jobClass), confirmedAt: new Date() } });
        await replaceChildren(tx, created.id, advancements, weapons);
        await tx.jobClassRevision.create({ data: { classKey: key, revision: 1, action: 'create', after, reason: 'Package seed' } });
        result.inserted.push(key);
      }
      return { classes: result, affiliations: affiliationSeed.result, races: raceSeed.result, unmatchedWeapons, advancementConflicts };
    },
    { timeout: 30_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}
