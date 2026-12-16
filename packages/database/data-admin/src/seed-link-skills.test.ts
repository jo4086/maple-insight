import assert from 'node:assert/strict';
import { test } from 'node:test';

import { validateLinkSkills } from '@maple/db/admin';

import { linkSkillSeeds } from './seed-link-skills-input';

test('link skill seed covers 31 links and 107 skillIDs split by jobID 800000', () => {
  const links = validateLinkSkills(linkSkillSeeds);
  const members = links.flatMap((l) => l.members);
  assert.equal(links.length, 31);
  assert.equal(members.length, 107);
  for (const m of members) assert.equal(m.role, Number(m.jobId) < 800000 ? 'owner' : 'receiver', m.skillId);
  const phantom = links.find((l) => l.name === '데들리 인스팅트')!;
  assert.deepEqual(
    phantom.members.map((m) => [m.skillId, m.role]),
    [
      ['20030204', 'owner'],
      ['80000002', 'receiver'],
    ],
  );
});
