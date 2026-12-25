import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildClientReleaseSeeds, classifyNotice, kstDay, type CdnEntry, type NoticeEntry } from './client-release-sources';

test('공지 제목 분류', () => {
  assert.deepEqual(classifyNotice('클라이언트 1.2.419(5) 업데이트 안내'), { kind: 'release', version: '1.2.419', minor: 5 });
  assert.deepEqual(classifyNotice('(수정2) 클라이언트 1.2.204 릴리즈(신규 HEXA 스킬, 스킬 조정)'), { kind: 'release', version: '1.2.204', minor: 0 });
  assert.deepEqual(classifyNotice('[패치완료] 12/15(화) ver1.2.209 마이너(2) 패치 (15:40 적용)'), { kind: 'release', version: '1.2.209', minor: 2 });
  assert.deepEqual(classifyNotice('[패치완료] 5/20(화) ver1.2.187 마이너버전(3) 패치'), { kind: 'release', version: '1.2.187', minor: 3 });
  assert.deepEqual(classifyNotice('[종료] 테스트월드 운영기간 안내(2026.12.12~2026.12.17)'), { kind: 'period', start: '2026-12-12', end: '2026-12-17' });
  assert.deepEqual(classifyNotice('(수정)[종료] 테스트월드 운영기간 안내(2023.11.9~11.15)'), { kind: 'period', start: '2023-11-09', end: '2023-11-15' });
  assert.deepEqual(classifyNotice('[종료] 테스트월드 운영기간 안내(2023.12.28~1.10)'), { kind: 'period', start: '2023-12-28', end: '2024-01-10' });
  assert.equal(classifyNotice('클라이언트 1.2.422 정식 업데이트 시 변경될 주요사항 안내'), undefined);
  assert.equal(classifyNotice('Tver.1.2.208 우수테스터 발표 안내'), undefined);
});

test('CDN 시각은 한국 날짜로(본섭 수요일 22시 GMT = 목요일)', () => {
  assert.equal(kstDay(new Date('Wed, 22 Jul 2026 22:41:00 GMT').toISOString()), '2026-07-23');
});

const cdn = (server: 'kms' | 'kmst', patch: number, lastModified: string): CdnEntry => ({ server, version: `1.2.${patch}`, path: `p${patch}`, lastModified });
const tw = (noticeId: number, title: string, date: string): NoticeEntry => ({
  source: 'testworld',
  noticeId,
  title,
  url: `https://maplestory.nexon.com/testworld/news/all/${noticeId}`,
  date,
});

test('짝(테섭 두 번이면 둘 다 같은 본섭), 운영기간, 마이너, 날짜 불일치 표시', () => {
  const rows = buildClientReleaseSeeds(
    [
      cdn('kms', 416, 'Wed, 17 Jun 2026 22:52:33 GMT'),
      cdn('kms', 417, 'Wed, 22 Jul 2026 22:41:00 GMT'),
      cdn('kmst', 202, 'Sat, 13 Jun 2026 09:41:58 GMT'),
      cdn('kmst', 203, 'Thu, 09 Jul 2026 06:49:53 GMT'),
      cdn('kmst', 204, 'Thu, 16 Jul 2026 07:41:09 GMT'),
      cdn('kmst', 205, 'Thu, 13 Aug 2026 06:42:02 GMT'),
    ],
    [
      tw(185, '[종료] 테스트월드 운영기간 안내(2026.7.9~2026.7.16)', '2026-07-09'),
      tw(186, '클라이언트 1.2.203 릴리즈(신규 HEXA 스킬 및 개선사항)', '2026-07-09'),
      tw(187, '[종료] 테스트월드 운영기간 안내(2026.7.16~2026.7.23)', '2026-07-16'),
      tw(190, '[패치완료] 7/20(월) ver1.2.204 마이너(2) 패치', '2026-07-20'),
      tw(193, '클라이언트 1.2.205 릴리즈', '2026-08-20'),
      { source: 'openapi', noticeId: 810, title: '클라이언트 1.2.417(3) 업데이트 안내', url: 'https://maplestory.nexon.com/news/update/810', date: '2026-07-24' },
    ],
  );
  const by = (key: string) => rows.find((r) => `${r.server}:${r.version}${r.minor ? `(${r.minor})` : ''}` === key)!;
  assert.deepEqual([by('kms:1.2.417').pairedVersion, by('kms:1.2.417').note], ['1.2.204', '테섭 패치 2번(1.2.203 · 1.2.204)']);
  assert.equal(by('kms:1.2.417').releasedOn, '2026-07-23');
  assert.deepEqual([by('kmst:1.2.203').pairedVersion, by('kmst:1.2.204').pairedVersion, by('kmst:1.2.202').pairedVersion], ['1.2.417', '1.2.417', '1.2.416']);
  assert.equal(by('kmst:1.2.205').pairedVersion, null); // 다음 본섭이 아직 없다
  assert.deepEqual([by('kmst:1.2.204').testStartsOn, by('kmst:1.2.204').testEndsOn], ['2026-07-16', '2026-07-23']);
  assert.equal(by('kmst:1.2.202').testStartsOn, null);
  assert.deepEqual([by('kmst:1.2.204(2)').releasedOn, by('kmst:1.2.204(2)').source, by('kmst:1.2.204(2)').notices.length], ['2026-07-20', 'testworld', 1]);
  assert.deepEqual([by('kms:1.2.417(3)').source, by('kms:1.2.417(3)').pairedVersion], ['openapi', null]);
  assert.equal(by('kmst:1.2.203').notices[0].noticeId, 186);
  assert.equal(by('kmst:1.2.205').note, '공지 날짜 2026-08-20 ≠ CDN 날짜 2026-08-13');
  assert.equal(by('kmst:1.2.203').note, null);
});
