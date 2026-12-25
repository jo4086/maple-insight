import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type ClientReleaseSeed, seedClientReleases, validateClientReleaseSeed } from './client-release.repo';

import { prisma } from '@/lib/prisma';

const row = (over: Partial<ClientReleaseSeed> = {}): ClientReleaseSeed => ({
  server: 'kmst',
  version: '1.2.209',
  minor: 0,
  releasedOn: '2026-12-12',
  cdnPath: 'PatchT/01209/01208to01209.patch',
  cdnUploadedAt: '2026-12-12T10:48:22.000Z',
  testStartsOn: '2026-12-12',
  testEndsOn: '2026-12-17',
  pairedServer: 'kms',
  pairedVersion: '1.2.422',
  pairStatus: 'inferred',
  source: 'cdn',
  note: null,
  notices: [
    {
      noticeSource: 'testworld',
      noticeId: 209,
      title: '클라이언트 1.2.209 릴리즈(메카닉 리마스터)',
      url: 'https://maplestory.nexon.com/testworld/news/all/209',
      postedOn: '2026-12-12',
    },
  ],
  ...over,
});

function fake() {
  const releases = new Map<string, Record<string, unknown>>();
  const notices = new Map<string, Record<string, unknown>>();
  const k = (w: { server: string; version: string; minor: number }) => `${w.server}|${w.version}|${w.minor}`;
  const tx = {
    clientRelease: {
      findUnique: async ({ where }: { where: { server_version_minor: { server: string; version: string; minor: number } } }) => releases.get(k(where.server_version_minor)) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const full = { releasedOn: null, cdnPath: null, cdnUploadedAt: null, testStartsOn: null, testEndsOn: null, pairedServer: null, pairedVersion: null, note: null, ...data };
        releases.set(k(data as never), full);
        return full;
      },
      update: async ({ where, data }: { where: { server_version_minor: { server: string; version: string; minor: number } }; data: Record<string, unknown> }) =>
        Object.assign(releases.get(k(where.server_version_minor))!, data),
    },
    clientReleaseNotice: {
      findUnique: async ({ where }: { where: { noticeSource_noticeId: { noticeSource: string; noticeId: number } } }) =>
        notices.get(`${where.noticeSource_noticeId.noticeSource}|${where.noticeSource_noticeId.noticeId}`) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => notices.set(`${data.noticeSource}|${data.noticeId}`, data),
    },
  };
  const original = prisma.$transaction;
  Object.defineProperty(prisma, '$transaction', { value: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx), configurable: true });
  return { releases, notices, restore: () => Object.defineProperty(prisma, '$transaction', { value: original, configurable: true }) };
}

test('넣고, 다시 넣으면 그대로, 빈 열만 채우고 다른 값은 보고만 한다', async (t) => {
  const db = fake();
  t.after(db.restore);
  const first = await seedClientReleases([row({ note: null, cdnPath: null })]);
  assert.deepEqual([first.inserted, first.noticesInserted], [['kmst:1.2.209'], 1]);
  const again = await seedClientReleases([row({ note: null, cdnPath: null })]);
  assert.deepEqual([again.unchanged, again.noticesInserted, again.differing], [['kmst:1.2.209'], 0, []]);
  const fill = await seedClientReleases([row({ note: '메모', pairedVersion: '1.2.423' })]);
  assert.deepEqual(fill.filled, ['kmst:1.2.209']);
  assert.deepEqual(fill.differing, [{ key: 'kmst:1.2.209', field: 'pairedVersion', current: '1.2.422', input: '1.2.423' }]);
  const stored = db.releases.get('kmst|1.2.209|0')!;
  assert.equal(stored.note, '메모');
  assert.equal(stored.cdnPath, 'PatchT/01209/01208to01209.patch');
  assert.equal(stored.pairedVersion, '1.2.422');
  assert.equal((stored.releasedOn as Date).toISOString().slice(0, 10), '2026-12-12');
  assert.equal(db.notices.get('testworld|209')!.version, '1.2.209');
});

test('입력 검사(migration CHECK와 같음)', () => {
  validateClientReleaseSeed([row(), row({ minor: 2, notices: [] })]);
  for (const bad of [
    [row(), row({ notices: [] })],
    [row({ version: '1.2' })],
    [row({ server: 'kms', pairedServer: 'kmst' })],
    [row({ pairedServer: 'kmst' })],
    [row({ pairedVersion: null })],
    [row({ testStartsOn: '2026-12-18' })],
    [row({ releasedOn: '2026-13-01' })],
    [row({ minor: -1 })],
    [row(), row({ minor: 1 })],
  ])
    assert.throws(() => validateClientReleaseSeed(bad as ClientReleaseSeed[]));
});
