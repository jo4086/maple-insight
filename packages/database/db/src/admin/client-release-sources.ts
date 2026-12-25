import type { ClientReleaseNoticeSeed, ClientReleaseSeed, ClientServer } from './client-release.repo';

/**
 * REQ005 패치 기록 입력 만들기(순수 함수, data-admin seed와 Electron 감지가 같이 쓴다). 출처 셋을 합친다.
 * - CDN 패치 파일 Last-Modified: 본섭 `Patch/00422/00421to00422.patch`, 테섭 `PatchT/01209/01208to01209.patch`
 * - 본섭 Open API 업데이트 공지 제목: 「클라이언트 1.2.419(5) 업데이트 안내」
 * - 테스트월드 소식 제목: 「클라이언트 1.2.209 릴리즈(…)」, 「[패치완료] … ver1.2.209 마이너(2) 패치」, 「테스트월드 운영기간 안내(2026.12.12~2026.12.17)」
 * 패치는 거의 목요일(한국 시간)이다. 본섭 파일은 수요일 22시 GMT 무렵(= 목요일 아침 KST)에 올라온다.
 */

export type CdnEntry = { server: ClientServer; version: string; path: string; lastModified: string };
export type NoticeEntry = { source: 'openapi' | 'testworld'; noticeId: number; title: string; url: string; date: string };

/** 짝: 마지막 테섭이 본섭보다 이 일수 안에 먼저(보통 4~7일). 테섭이 두 번이면 첫 테섭은 그 두 배까지 본다. */
const PAIR_WINDOW_DAYS = 21;

/** 릴리즈 공지와 CDN 파일 날짜가 이보다 멀면 기록에 적는다 */
const MISMATCH_DAYS = 3;

const releaseKey = (server: string, version: string, minor: number) => `${server}:${version}:${minor}`;

/** ISO 시각 → 한국 날짜 YYYY-MM-DD */
export function kstDay(iso: string): string {
  return new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);
}
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** 공지 제목 → 어떤 패치 공지인지 */
export type NoticeKind = { kind: 'release'; version: string; minor: number } | { kind: 'period'; start: string; end: string } | undefined;

export function classifyNotice(title: string): NoticeKind {
  const release = /클라이언트\s*(\d+\.\d+\.\d+)(?:\((\d+)\))?\s*(?:릴리즈|업데이트 안내)/.exec(title);
  if (release && !/정식 업데이트 시/.test(title)) return { kind: 'release', version: release[1], minor: Number(release[2] ?? 0) };
  const minor = /ver\s*(\d+\.\d+\.\d+)\s*마이너(?:버전)?\s*\((\d+)\)/.exec(title);
  if (minor) return { kind: 'release', version: minor[1], minor: Number(minor[2]) };
  const period = /운영기간 안내\((\d{4})\.(\d{1,2})\.(\d{1,2})\s*~\s*(?:(\d{4})\.)?(\d{1,2})\.(\d{1,2})\)/.exec(title);
  if (period) {
    const [, y1, m1, d1, y2, m2, d2] = period;
    // 끝 연도가 없으면 시작 연도(달이 줄면 다음 해)
    const endYear = y2 ?? String(Number(m2) < Number(m1) ? Number(y1) + 1 : Number(y1));
    const pad = (v: string) => v.padStart(2, '0');
    return { kind: 'period', start: `${y1}-${pad(m1)}-${pad(d1)}`, end: `${endYear}-${pad(m2)}-${pad(d2)}` };
  }
  return undefined;
}

function emptyRow(server: ClientServer, version: string, minor: number, source: ClientReleaseSeed['source']): ClientReleaseSeed {
  return {
    server,
    version,
    minor,
    releasedOn: null,
    cdnPath: null,
    cdnUploadedAt: null,
    testStartsOn: null,
    testEndsOn: null,
    pairedServer: null,
    pairedVersion: null,
    pairStatus: 'inferred',
    source,
    note: null,
    notices: [],
  };
}

const compareVersion = (a: string, b: string) => {
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

export function buildClientReleaseSeeds(cdn: CdnEntry[], notices: NoticeEntry[]): ClientReleaseSeed[] {
  const rows = new Map<string, ClientReleaseSeed>();
  const get = (server: ClientServer, version: string, minor: number, source: ClientReleaseSeed['source']) => {
    const key = releaseKey(server, version, minor);
    if (!rows.has(key)) rows.set(key, emptyRow(server, version, minor, source));
    return rows.get(key)!;
  };

  for (const entry of cdn) {
    const row = get(entry.server, entry.version, 0, 'cdn');
    row.cdnPath = entry.path;
    row.cdnUploadedAt = new Date(entry.lastModified).toISOString();
    row.releasedOn = kstDay(row.cdnUploadedAt);
  }

  const periods: { start: string; end: string }[] = [];
  for (const n of [...notices].sort((a, b) => a.noticeId - b.noticeId)) {
    const kind = classifyNotice(n.title);
    if (!kind) continue;
    if (kind.kind === 'period') {
      if (n.source === 'testworld') periods.push({ start: kind.start, end: kind.end });
      continue;
    }
    const server: ClientServer = n.source === 'testworld' ? 'kmst' : 'kms';
    const row = get(server, kind.version, kind.minor, n.source);
    row.releasedOn ??= n.date;
    // 테섭 1.2.171~174는 공지 버전과 CDN 번호가 한 칸 어긋난다(2024): 고르지 않고 적어 둔다
    if (kind.minor === 0 && row.cdnPath && Math.abs(days(row.releasedOn, n.date)) > MISMATCH_DAYS) {
      const mark = `공지 날짜 ${n.date} ≠ CDN 날짜 ${row.releasedOn}`;
      if (!row.note?.includes(mark)) row.note = row.note ? `${row.note}; ${mark}` : mark;
    }
    const notice: ClientReleaseNoticeSeed = { noticeSource: n.source, noticeId: n.noticeId, title: n.title, url: n.url, postedOn: n.date };
    row.notices.push(notice);
  }

  const sorted = (server: ClientServer) =>
    [...rows.values()].filter((r) => r.server === server && r.minor === 0 && r.releasedOn).sort((a, b) => compareVersion(a.version, b.version));
  const live = sorted('kms');
  const test = sorted('kmst');

  // 운영기간: 같은 날 올라온 릴리즈, 없으면 시작일 이전 마지막 테섭 버전
  for (const p of periods) {
    const target = [...test].reverse().find((r) => r.releasedOn! <= p.start && days(r.releasedOn!, p.start) <= 7);
    if (target && !target.testStartsOn) {
      target.testStartsOn = p.start;
      target.testEndsOn = p.end;
    }
  }

  // 짝: 본섭 하나마다 직전 본섭 이후 ~ 이번 본섭 전에 나온 테섭(마지막 것이 21일 안일 때). 창 안의 테섭은 모두 이 본섭과 짝.
  live.forEach((k, i) => {
    const previous = live[i - 1]?.releasedOn ?? '0000-00-00';
    const window = test.filter((t) => t.releasedOn! < k.releasedOn! && t.releasedOn! > previous && days(t.releasedOn!, k.releasedOn!) <= PAIR_WINDOW_DAYS * 2);
    const last = window[window.length - 1];
    if (!last || days(last.releasedOn!, k.releasedOn!) > PAIR_WINDOW_DAYS) return;
    k.pairedServer = 'kmst';
    k.pairedVersion = last.version;
    if (window.length > 1) {
      const mark = `테섭 패치 ${window.length}번(${window.map((t) => t.version).join(' · ')})`;
      k.note = k.note ? `${mark}; ${k.note}` : mark;
    }
    for (const t of window) {
      t.pairedServer = 'kms';
      t.pairedVersion = k.version;
    }
  });

  return [...rows.values()].sort((a, b) => a.server.localeCompare(b.server) || compareVersion(a.version, b.version) || a.minor - b.minor);
}
