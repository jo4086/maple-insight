import 'dotenv/config';

import { disconnectDb } from '@maple/db';
import { seedJobClasses } from '@maple/db/admin';

import { buildJobClassSeedInput } from './seed-job-classes-input';

async function main(): Promise<void> {
  const { input, unmatchedClasses } = buildJobClassSeedInput();
  const result = await seedJobClasses(input);

  console.log('Job class seed result:', { ...result, unmatchedClasses });
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });
