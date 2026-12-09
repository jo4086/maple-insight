import 'dotenv/config';

import { zeroSkillRuleVocabulary } from '@maple/data-skill';
import { disconnectDb } from '@maple/db';
import { seedSkillInjectionRules } from '@maple/db/admin';

import { buildSkillInjectionRuleSeedInput } from './seed-skill-injection-rules-input';

async function main(): Promise<void> {
  const result = await seedSkillInjectionRules(buildSkillInjectionRuleSeedInput(), zeroSkillRuleVocabulary);

  console.log('Seeded skill injection rules:', {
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
