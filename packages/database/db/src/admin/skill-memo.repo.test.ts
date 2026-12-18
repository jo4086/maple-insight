import assert from 'node:assert/strict';
import { test } from 'node:test';

import { saveSkillMemo, SkillMemoValidationError } from './skill-memo.repo';

import { prisma } from '@/lib/prisma';

function fake() {
  const rows = new Map<string, string>();
  const original = prisma.skillMemo;
  const client = {
    upsert: async ({ where, create, update }: { where: { skillId: string }; create: { skillId: string; memo: string }; update: { memo: string } }) => {
      rows.set(where.skillId, rows.has(where.skillId) ? update.memo : create.memo);
      return { skillId: where.skillId, memo: rows.get(where.skillId)!, updatedAt: new Date(0) };
    },
    deleteMany: async ({ where }: { where: { skillId: string } }) => ({ count: Number(rows.delete(where.skillId)) }),
  };
  Object.defineProperty(prisma, 'skillMemo', { value: client, configurable: true });
  return { rows, restore: () => Object.defineProperty(prisma, 'skillMemo', { value: original, configurable: true }) };
}

test('memo is trimmed, replaced, and removed when blank', async (t) => {
  const db = fake();
  t.after(db.restore);
  assert.equal((await saveSkillMemo('31141501', '  지속시간 정보 '))!.memo, '지속시간 정보');
  assert.equal((await saveSkillMemo('31141501', '지속시간만'))!.memo, '지속시간만');
  assert.equal(await saveSkillMemo('31141501', '   '), null);
  assert.equal(db.rows.size, 0);
  assert.equal(await saveSkillMemo('31141502', ''), null);
});

test('memo input is validated', async () => {
  for (const [id, memo] of [
    ['31x', 'a'],
    [31141501, 'a'],
    ['31141501', null],
    ['31141501', 'a'.repeat(201)],
  ])
    await assert.rejects(saveSkillMemo(id, memo), SkillMemoValidationError);
});
