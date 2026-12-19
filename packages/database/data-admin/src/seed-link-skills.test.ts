import assert from 'node:assert/strict';
import { test } from 'node:test';

import { validateLinkSkills } from '@maple/db/admin';

import { linkSkillSeeds } from './seed-link-skills-input';

test('link skill seed covers 31 links and 107 skillIDs split by jobID 800000 with merged and dummy skillIDs', () => {
  const links = validateLinkSkills(linkSkillSeeds);
  const members = links.flatMap((l) => l.members);
  assert.equal(links.length, 31);
  assert.equal(members.length, 107);
  for (const m of members) assert.equal(m.role === 'owner', Number(m.jobId) < 800000, m.skillId);
  const byRole = (role: string) => members.filter((m) => m.role === role).map((m) => m.skillId);
  assert.deepEqual(byRole('merged'), ['80002758', '80002762', '80002766', '80002770', '80002774', '80000055', '80000329']);
  // merged가 있는 링크의 직업별 receiver는 GMS 값이라 dummy다(2026-12-19).
  const gms = links.filter((l) => l.members.some((m) => m.role === 'merged')).flatMap((l) => l.members.filter((m) => m.role === 'dummy' && m.variant).map((m) => m.skillId));
  assert.equal(gms.length, 24);
  assert.deepEqual(
    byRole('dummy').filter((id) => !gms.includes(id)),
    ['80004270', '80003018', '80004283', '80003070'],
  );
  for (const l of links) if (l.members.some((m) => m.role === 'merged')) assert.ok(!l.members.some((m) => m.role === 'receiver'), l.name);
  for (const m of members) if (m.role === 'merged') assert.equal(m.variant, null, m.skillId);
  const phantom = links.find((l) => l.name === '데들리 인스팅트')!;
  assert.deepEqual(
    phantom.members.map((m) => [m.skillId, m.role]),
    [
      ['20030204', 'owner'],
      ['80000002', 'receiver'],
    ],
  );
});
