import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config } from 'dotenv';

import type { CdnEntry, NoticeEntry } from './client-releases';

/**
 * REQ005 패치 기록 출처를 모아 `client-releases-sources.json`에 남긴다(네트워크). seed는 이 파일만 읽는다.
 * - CDN: 시작 버전부터 파일이 없을 때까지 HEAD(본섭 1.2.368~, 테섭 1.2.158~ = 테스트월드 소식이 남아 있는 범위)
 * - 테스트월드 소식: 모든 쪽(로그인 없는 HTML)
 * - 본섭 Open API 업데이트 공지: 최근 20개(NEXON_API_KEY, 출력하지 않는다)
 */
const CDN = 'http://maplestory.dn.nexoncdn.co.kr';
const SITE = 'https://maplestory.nexon.com';
const START = { kms: 368, kmst: 158 } as const;
export const SOURCES_FILE = fileURLToPath(new URL('./client-releases-sources.json', import.meta.url));

// 키는 db 패키지 .env에 있다(analyze-notice-skills와 같음)
config({ path: fileURLToPath(new URL('../../db/.env', import.meta.url)), quiet: true });

const pad = (n: number) => String(n).padStart(5, '0');
function cdnPath(server: 'kms' | 'kmst', patch: number) {
  return server === 'kms' ? `Patch/${pad(patch)}/${pad(patch - 1)}to${pad(patch)}.patch` : `PatchT/${pad(1000 + patch)}/${pad(999 + patch)}to${pad(1000 + patch)}.patch`;
}

async function collectCdn(server: 'kms' | 'kmst'): Promise<CdnEntry[]> {
  const entries: CdnEntry[] = [];
  for (let patch = START[server]; ; patch++) {
    const path = cdnPath(server, patch);
    const response = await fetch(`${CDN}/${path}`, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
    const lastModified = response.headers.get('last-modified');
    if (!response.ok || !lastModified) break;
    entries.push({ server, version: `1.2.${patch}`, path, lastModified });
  }
  return entries;
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|\w+);/g, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e] ?? m)))
    .replace(/\s+/g, ' ')
    .trim();

/** 테스트월드 목록 한 쪽(Electron testworld-notices.ts와 같은 구조) */
export function parseTestworldPage(html: string): NoticeEntry[] {
  const rows: NoticeEntry[] = [];
  for (const m of html.matchAll(/<a href="\/testworld\/news\/\w+\/(\d+)(?:\?[^"]*)?">[\s\S]*?<span>([\s\S]*?)<\/span>[\s\S]*?<dd>(\d{4})\.(\d{2})\.(\d{2})<\/dd>/gi)) {
    const noticeId = Number(m[1]);
    rows.push({
      source: 'testworld',
      noticeId,
      title: text(m[2].replace(/<em class="modify_common"[^>]*>[\s\S]*?<\/em>/gi, '')),
      url: `${SITE}/testworld/news/all/${noticeId}`,
      date: `${m[3]}-${m[4]}-${m[5]}`,
    });
  }
  return rows;
}

async function collectTestworld(): Promise<NoticeEntry[]> {
  const all = new Map<number, NoticeEntry>();
  for (let page = 1; page <= 100; page++) {
    const response = await fetch(`${SITE}/Testworld/News/All?page=${page}`, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`테스트월드 ${page}쪽 ${response.status}`);
    const rows = parseTestworldPage(await response.text()).filter((r) => !all.has(r.noticeId));
    if (!rows.length) break;
    for (const row of rows) all.set(row.noticeId, row);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!all.size) throw new Error('테스트월드 소식을 하나도 읽지 못했다(페이지 구조 변경?)');
  return [...all.values()].sort((a, b) => a.noticeId - b.noticeId);
}

async function collectOpenApi(): Promise<NoticeEntry[]> {
  const key = process.env.NEXON_API_KEY;
  if (!key) throw new Error('NEXON_API_KEY가 없다');
  const response = await fetch('https://open.api.nexon.com/maplestory/v1/notice-update', { headers: { 'x-nxopen-api-key': key }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Open API ${response.status}`);
  const body = (await response.json()) as { update_notice: { notice_id: number; title: string; url: string; date: string }[] };
  return body.update_notice.map((n) => ({ source: 'openapi', noticeId: n.notice_id, title: n.title, url: n.url, date: n.date.slice(0, 10) }));
}

async function main() {
  const [kms, kmst, testworld, openapi] = await Promise.all([collectCdn('kms'), collectCdn('kmst'), collectTestworld(), collectOpenApi()]);
  const sources = { collectedAt: new Date().toISOString(), cdn: [...kms, ...kmst], notices: [...openapi, ...testworld] };
  await writeFile(SOURCES_FILE, JSON.stringify(sources, null, 2) + '\n');
  console.log('Collected client release sources:', { kms: kms.length, kmst: kmst.length, testworld: testworld.length, openapi: openapi.length });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
