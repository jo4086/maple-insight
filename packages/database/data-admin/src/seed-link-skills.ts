import 'dotenv/config';

import { disconnectDb } from '@maple/db';
import { seedLinkSkills } from '@maple/db/admin';

import { linkSkillSeeds } from './seed-link-skills-input';

async function main(): Promise<void> {
  // `--update`: 확정 목록과 다른 링크를 목록대로 고친다(승인 후에만).
  const result = await seedLinkSkills(linkSkillSeeds, { update: process.argv.includes('--update') });

  console.log('Seeded link skills:', {
    inserted: result.inserted.length,
    unchanged: result.unchanged.length,
    differing: result.differing,
    updated: result.updated,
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
