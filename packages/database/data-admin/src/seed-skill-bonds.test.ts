import assert from 'node:assert/strict';
import { test } from 'node:test';

import { validateSkillBondSeed } from '@maple/db/admin';

import { buildSkillBondSeed } from './seed-skill-bonds-input';

test('생성 JSON과 표시 가능한 원본 코어를 버전 구간으로 합친다', () => {
  const { bonds, parts, fifthCores } = validateSkillBondSeed(buildSkillBondSeed());
  assert.ok(bonds.length && parts.length);
  assert.ok(parts.every((p) => p.source === 'doc'));
  const mechanic = fifthCores.filter((c) => c.jobClassKey === 'mechanic');
  assert.deepEqual(
    mechanic.filter((c) => c.untilVersion === '1.2.422').map((c) => c.skillId),
    ['400051009'],
  );
  assert.deepEqual(
    mechanic.filter((c) => c.sinceVersion === '1.2.422').map((c) => c.skillId),
    ['400051104'],
  );
  assert.equal(mechanic.filter((c) => !c.sinceVersion && !c.untilVersion).length, 3);
  assert.equal(fifthCores.find((c) => c.jobClassKey === 'bishop' && c.skillId === '400021032')?.skillName, '엔젤 오브 제미니');
});
