import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { validateJobClassInput } from '@maple/db/admin';
import { finalClassJobIdMap } from '@maple/generator';

import { buildJobClassSeedInput } from './seed-job-classes-input';

test('converts package job metadata with shared advancements', () => {
  const { input, unmatchedClasses } = buildJobClassSeedInput();
  assert.equal(input.affiliations.length, 9);
  assert.equal(input.races.length, 14);
  assert.equal(input.classes.length, 47);
  assert.deepEqual(unmatchedClasses, []);
  assert.ok(input.affiliations.some(({ key }) => key === 'friends-world'));
  assert.ok(!input.races.some(({ label }) => label === '마족'));

  const classes = input.classes.map((row) => validateJobClassInput({ ...row, weapons: [] }));
  const advancements = classes.flatMap((row) => row.advancements);
  assert.equal(advancements.length, 284);
  assert.equal(advancements.filter(({ jobId }) => jobId === '000').length, 15);
  for (const jobClass of classes) {
    const sourceIds = finalClassJobIdMap[jobClass.displayName as keyof typeof finalClassJobIdMap];
    assert.deepEqual(
      jobClass.advancements.map(({ jobId }) => jobId),
      [...sourceIds],
    );
  }
  assert.deepEqual(
    classes.find(({ key }) => key === 'dual-blader')?.advancements.map(({ stage }) => stage),
    [0, 1, 1.5, 2, 2.5, 3, 4, 6],
  );
  const xenon = classes.find(({ key }) => key === 'xenon');
  assert.deepEqual(xenon?.classGroupKeys, ['thief', 'pirate']);
  assert.deepEqual(xenon?.mainStats, ['STR', 'DEX', 'LUK']);
  assert.deepEqual(xenon?.subStats, []);
  assert.deepEqual(classes.find(({ key }) => key === 'demon-avenger')?.subStats, []);
  assert.deepEqual(classes.find(({ key }) => key === 'shadower')?.subStats, ['DEX', 'STR']);
  assert.equal(classes.find(({ key }) => key === 'len')?.raceKey, 'rabbit-anima');
  assert.equal(classes.find(({ key }) => key === 'hero')?.raceKey, 'human');
});

test('matches explicit weapon links against the package weapon-type seed labels', () => {
  const { input } = buildJobClassSeedInput();
  const weaponTypes = JSON.parse(readFileSync(new URL('../../../game-data/equipment/data/weapon-types.json', import.meta.url), 'utf8')) as {
    category: string;
    normalizedPart: string;
  }[];
  const classKeys = new Set(input.classes.map(({ key }) => key));
  assert.equal(input.weapons.filter(({ slot }) => slot === 'primary').length, 17);
  assert.equal(input.weapons.filter(({ slot }) => slot === 'secondary').length, 47);
  const unmatched = input.weapons.filter(
    ({ classKey, slot, part }) =>
      !classKeys.has(classKey) ||
      !weaponTypes.some(({ category, normalizedPart }) => category === (slot === 'primary' ? 'weapon' : 'subWeapon') && normalizedPart === part.replace(/\s+/g, '')),
  );
  assert.deepEqual(unmatched, []);
});
