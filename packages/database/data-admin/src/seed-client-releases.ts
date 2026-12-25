import 'dotenv/config';

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { disconnectDb } from '@maple/db';
import { seedClientReleases } from '@maple/db/admin';

import { buildClientReleaseSeeds, type CdnEntry, type NoticeEntry } from './client-releases';

/** REQ005 패치 기록 seed: `collect:client-releases`가 남긴 출처 파일로 만든다. 있는 값은 덮어쓰지 않는다. */
async function main(): Promise<void> {
  const file = fileURLToPath(new URL('./client-releases-sources.json', import.meta.url));
  const sources = JSON.parse(await readFile(file, 'utf8')) as { cdn: CdnEntry[]; notices: NoticeEntry[] };
  const rows = buildClientReleaseSeeds(sources.cdn, sources.notices);
  if (process.argv.includes('--dry-run')) {
    for (const r of rows)
      console.log(
        [
          r.server,
          r.version + (r.minor ? `(${r.minor})` : ''),
          r.releasedOn,
          r.pairedVersion ?? '-',
          r.testStartsOn ? `${r.testStartsOn}~${r.testEndsOn}` : '',
          r.notices.length,
          r.note ?? '',
        ].join('\t'),
      );
    console.log('rows', rows.length);
    return;
  }
  const result = await seedClientReleases(rows);
  console.log('Seeded client releases:', {
    inserted: result.inserted.length,
    filled: result.filled.length,
    unchanged: result.unchanged.length,
    differing: result.differing,
    noticesInserted: result.noticesInserted,
  });
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });
