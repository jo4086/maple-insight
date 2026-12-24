import 'dotenv/config';

import { disconnectDb } from '@maple/db';
import { seedSkillBonds } from '@maple/db/admin';

import { buildSkillBondSeed } from './seed-skill-bonds-input';

async function main() {
  const result = await seedSkillBonds(buildSkillBondSeed(), { update: process.argv.includes('--update') });
  for (const [name, { inserted, unchanged, differing, updated }] of Object.entries(result)) {
    console.log(name, { inserted: inserted.length, unchanged: unchanged.length, differing, updated });
  }
}
main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
