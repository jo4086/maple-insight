import 'dotenv/config';

import { disconnectDb } from '@maple/db';
import { seedLinkSkills } from '@maple/db/admin';

import { linkSkillSeeds } from './seed-link-skills-input';

async function main(): Promise<void> {
  const result = await seedLinkSkills(linkSkillSeeds);

  console.log('Seeded link skills:', {
    inserted: result.inserted.length,
    unchanged: result.unchanged.length,
    differing: result.differing,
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
