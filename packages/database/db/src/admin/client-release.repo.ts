import { prisma } from '@/lib/prisma';

export * from './client-release-sources';

/**
 * REQ005 클라이언트 패치 기록(본섭 kms · 테섭 kmst) repository.
 *
 * 패치 이력은 사실 기록이라 seed가 이미 있는 값을 덮어쓰지 않는다: 빈 열만 채우고, 다른 값은 보고만 한다.
 * 짝 버전은 양쪽 행에 함께 적고, 차이는 고정이 아니다(1.2.416까지 214, 1.2.417부터 213).
 */

export type ClientServer = 'kms' | 'kmst';
export type ClientReleaseNoticeSeed = {
  noticeSource: 'openapi' | 'testworld';
  noticeId: number;
  title: string;
  url: string;
  /** YYYY-MM-DD */
  postedOn: string;
};
export type ClientReleaseSeed = {
  server: ClientServer;
  version: string;
  minor: number;
  /** YYYY-MM-DD(한국 시간) */
  releasedOn: string | null;
  cdnPath: string | null;
  /** ISO 시각 */
  cdnUploadedAt: string | null;
  testStartsOn: string | null;
  testEndsOn: string | null;
  pairedServer: ClientServer | null;
  pairedVersion: string | null;
  pairStatus: 'inferred' | 'confirmed';
  source: 'cdn' | 'openapi' | 'testworld' | 'manual';
  note: string | null;
  notices: ClientReleaseNoticeSeed[];
};
export type ClientReleaseSeedResult = {
  inserted: string[];
  filled: string[];
  unchanged: string[];
  /** 이미 있는 값과 입력이 다른 열(덮어쓰지 않음) */
  differing: { key: string; field: string; current: string; input: string }[];
  noticesInserted: number;
};

const FIELDS = ['releasedOn', 'cdnPath', 'cdnUploadedAt', 'testStartsOn', 'testEndsOn', 'pairedServer', 'pairedVersion', 'note'] as const;
type Field = (typeof FIELDS)[number];
const DATE_FIELDS = new Set<Field>(['releasedOn', 'testStartsOn', 'testEndsOn']);
const VERSION = /^\d+\.\d+\.\d+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const clientReleaseKey = (row: { server: string; version: string; minor: number }) => `${row.server}:${row.version}${row.minor ? `(${row.minor})` : ''}`;

function fail(key: string, message: string): never {
  throw new Error(`잘못된 패치 기록 ${key}: ${message}`);
}
function checkDay(key: string, value: string | null) {
  if (value !== null && (!DAY.test(value) || Number.isNaN(Date.parse(value + 'T00:00:00Z')))) fail(key, '날짜 ' + value);
}

/** migration의 CHECK와 같은 규칙을 DB에 가기 전에 검사한다. */
export function validateClientReleaseSeed(rows: ClientReleaseSeed[]) {
  const keys = new Set<string>();
  const notices = new Set<string>();
  for (const row of rows) {
    const key = clientReleaseKey(row);
    if (keys.has(key)) fail(key, '중복');
    keys.add(key);
    if (!['kms', 'kmst'].includes(row.server)) fail(key, '서버');
    if (!VERSION.test(row.version)) fail(key, '버전');
    if (!Number.isInteger(row.minor) || row.minor < 0) fail(key, '마이너');
    if (!['inferred', 'confirmed'].includes(row.pairStatus)) fail(key, '짝 상태');
    if (!['cdn', 'openapi', 'testworld', 'manual'].includes(row.source)) fail(key, '출처');
    for (const field of ['releasedOn', 'testStartsOn', 'testEndsOn'] as const) checkDay(key, row[field]);
    if (row.cdnUploadedAt !== null && Number.isNaN(Date.parse(row.cdnUploadedAt))) fail(key, 'CDN 시각');
    if (row.server !== 'kmst' && (row.testStartsOn || row.testEndsOn)) fail(key, '운영기간은 테섭만');
    if (row.testStartsOn && row.testEndsOn && row.testStartsOn > row.testEndsOn) fail(key, '운영기간 순서');
    if ((row.pairedServer === null) !== (row.pairedVersion === null)) fail(key, '짝은 서버 · 버전을 함께');
    if (row.pairedServer !== null && (row.pairedServer === row.server || !['kms', 'kmst'].includes(row.pairedServer))) fail(key, '짝 서버');
    if (row.pairedVersion !== null && !VERSION.test(row.pairedVersion)) fail(key, '짝 버전');
    for (const n of row.notices) {
      const id = `${n.noticeSource}:${n.noticeId}`;
      if (notices.has(id)) fail(key, '공지 중복 ' + id);
      notices.add(id);
      if (!['openapi', 'testworld'].includes(n.noticeSource) || !Number.isSafeInteger(n.noticeId) || n.noticeId <= 0) fail(key, '공지 ' + id);
      if (!n.title.trim() || !/^https:\/\//.test(n.url)) fail(key, '공지 제목 · 주소 ' + id);
      checkDay(key, n.postedOn);
    }
  }
}

const toDate = (field: Field, value: string) => (DATE_FIELDS.has(field) ? new Date(value + 'T00:00:00Z') : field === 'cdnUploadedAt' ? new Date(value) : value);
function show(field: Field, value: unknown): string {
  if (value instanceof Date) return DATE_FIELDS.has(field) ? value.toISOString().slice(0, 10) : value.toISOString();
  return String(value);
}

/**
 * 패치 기록을 넣는다(한 transaction). 없는 행은 만들고, 있는 행은 빈 열만 채운다. 공지는 없는 것만 넣는다.
 * 입력에 없는 행 · 공지는 지우지 않는다. 다시 실행해도 결과가 같다.
 */
export async function seedClientReleases(rows: ClientReleaseSeed[]): Promise<ClientReleaseSeedResult> {
  validateClientReleaseSeed(rows);
  const result: ClientReleaseSeedResult = { inserted: [], filled: [], unchanged: [], differing: [], noticesInserted: 0 };
  await prisma.$transaction(
    async (tx) => {
      for (const row of rows) {
        const key = clientReleaseKey(row);
        const where = { server_version_minor: { server: row.server, version: row.version, minor: row.minor } };
        const current = await tx.clientRelease.findUnique({ where });
        if (!current) {
          const data: Record<string, unknown> = { server: row.server, version: row.version, minor: row.minor, pairStatus: row.pairStatus, source: row.source };
          for (const field of FIELDS) if (row[field] !== null) data[field] = toDate(field, row[field]!);
          await tx.clientRelease.create({ data: data as Parameters<typeof tx.clientRelease.create>[0]['data'] });
          result.inserted.push(key);
        } else {
          const fill: Record<string, unknown> = {};
          for (const field of FIELDS) {
            const input = row[field];
            if (input === null) continue;
            const value = current[field];
            if (value === null) fill[field] = toDate(field, input);
            else if (show(field, value) !== show(field, toDate(field, input)))
              result.differing.push({ key, field, current: show(field, value), input: show(field, toDate(field, input)) });
          }
          if (Object.keys(fill).length) {
            await tx.clientRelease.update({ where, data: fill });
            result.filled.push(key);
          } else result.unchanged.push(key);
        }
        for (const n of row.notices) {
          const exists = await tx.clientReleaseNotice.findUnique({
            where: { noticeSource_noticeId: { noticeSource: n.noticeSource, noticeId: n.noticeId } },
          });
          if (exists) continue;
          await tx.clientReleaseNotice.create({
            data: { ...n, postedOn: new Date(n.postedOn + 'T00:00:00Z'), server: row.server, version: row.version, minor: row.minor },
          });
          result.noticesInserted++;
        }
      }
    },
    { timeout: 60_000 },
  );
  return result;
}

/** 패치 기록(최근 것부터), 공지 포함 */
export function listClientReleases(options: { server?: ClientServer } = {}) {
  return prisma.clientRelease.findMany({
    where: options.server ? { server: options.server } : undefined,
    orderBy: [{ releasedOn: 'desc' }, { server: 'asc' }, { minor: 'desc' }],
    include: { notices: { orderBy: { noticeId: 'asc' } } },
  });
}
