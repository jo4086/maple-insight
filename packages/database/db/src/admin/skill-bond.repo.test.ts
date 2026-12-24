import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listSkillBonds, seedSkillBonds, validateSkillBondSeed, type SkillBondSeed } from './skill-bond.repo';

import { prisma } from '@/lib/prisma';

function sample(): SkillBondSeed {
  const range = { jobClassKey: 'hero', sinceVersion: '1.2.9', untilVersion: '1.2.10' };
  const skill = { skillId: '123', skillName: '스킬', position: 0 };
  return {
    bonds: [
      {
        ...range,
        key: 'fifth:hero:123',
        tier: 'fifth',
        kind: 'enhance',
        title: null,
        note: null,
        status: 'inferred',
        iconSkillIds: ['123'],
        members: [{ ...skill, jobId: '40000' }],
      },
    ],
    parts: [{ ...range, ...skill, parentSkillId: '456', source: 'doc' }],
    fifthCores: [{ ...range, ...skill }],
  };
}

test('잘못된 입력은 트랜잭션 전에 거절한다', async (t) => {
  const original = prisma.$transaction;
  t.after(() => {
    prisma.$transaction = original;
  });
  prisma.$transaction = () => assert.fail('transaction');
  const input = sample();
  const [bond] = input.bonds;
  for (const change of [
    { members: [] },
    { members: [...bond.members, { ...bond.members[0], position: 1 }] },
    { tier: 'x' },
    { kind: 'x' },
    { status: 'x' },
    { iconSkillIds: ['x'] },
    { sinceVersion: '1.2' },
    { sinceVersion: '1.2.10.1' },
  ]) {
    assert.throws(() => validateSkillBondSeed({ ...input, bonds: [{ ...bond, ...change } as typeof bond] }));
  }
  for (const rows of Object.values(input)) {
    rows.push(rows[0]);
    assert.throws(() => validateSkillBondSeed(input), /중복/);
    rows.pop();
  }
  input.parts[0].parentSkillId = 'x';
  await assert.rejects(seedSkillBonds(input), /skillID/);
});

test('재실행과 차이 보고는 이력을 만들지 않고 승인한 변경만 기록한다', async () => {
  const original = prisma.$transaction;
  const revisions: { target: string; action: string; before?: unknown; after: unknown }[] = [];
  function table() {
    const rows: unknown[] = [];
    function save({ data }: { data: Record<string, unknown> & { members?: { create: unknown } } }) {
      rows[0] = data.members ? { ...data, members: data.members.create } : data;
    }
    return { findMany: () => rows, create: save, update: save };
  }
  const tx = {
    skillBond: table(),
    skillPart: table(),
    jobFifthSkillCore: table(),
    skillBondRevision: { create: ({ data }: { data: (typeof revisions)[number] }) => revisions.push(data) },
  };
  prisma.$transaction = (async (run: (client: typeof tx) => Promise<unknown>) => run(tx)) as typeof original;
  try {
    const input = sample();
    for (const counts of Object.values(await seedSkillBonds(input))) assert.equal(counts.inserted.length, 1);
    for (const counts of Object.values(await seedSkillBonds(input))) assert.equal(counts.unchanged.length, 1);
    assert.deepEqual(await listSkillBonds({ version: '1.2.9' }), input);
    assert.deepEqual(await listSkillBonds({ version: '1.2.10' }), { bonds: [], parts: [], fifthCores: [] });
    const changed = sample();
    changed.bonds[0].members[0].skillName = '변경';
    changed.parts[0].source = 'manual';
    changed.fifthCores[0].position = 1;
    for (const counts of Object.values(await seedSkillBonds(changed))) assert.equal(counts.differing.length, 1);
    assert.equal(revisions.length, 3);
    for (const counts of Object.values(await seedSkillBonds(changed, { update: true }))) assert.equal(counts.updated.length, 1);
    assert.equal(revisions.length, 6);
    assert.deepEqual(
      revisions.slice(0, 3).map((r) => r.target),
      ['bond', 'part', 'fifth_core'],
    );
    assert.ok(revisions.every((r) => r.action === 'seed'));
    assert.deepEqual(
      revisions.slice(3).map((r) => r.before),
      [input.bonds[0], input.parts[0], input.fifthCores[0]],
    );
    assert.deepEqual(
      revisions.slice(3).map((r) => r.after),
      [changed.bonds[0], changed.parts[0], changed.fifthCores[0]],
    );
  } finally {
    prisma.$transaction = original;
  }
});
