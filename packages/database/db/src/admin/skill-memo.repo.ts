import { prisma } from '@/lib/prisma';

/**
 * REQ004 스킬 메모 repository.
 *
 * skillID마다 사용자가 적는 짧은 메모다(예: 나이트메어 31141501 「지속시간 정보」). 빈 메모를 저장하면 지운다.
 */

export type SkillMemo = { skillId: string; memo: string; updatedAt: Date };

export const SKILL_MEMO_MAX = 200;

export class SkillMemoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SkillMemoValidationError';
  }
}

export function listSkillMemos(): Promise<SkillMemo[]> {
  return prisma.skillMemo.findMany({ orderBy: { skillId: 'asc' } });
}

/** 메모를 저장한다. 앞뒤 공백을 빼고 비면 지운다(없는 메모를 지우는 것도 성공). 저장 결과를 돌려준다. */
export async function saveSkillMemo(skillId: unknown, memo: unknown): Promise<SkillMemo | null> {
  if (typeof skillId !== 'string' || !/^[0-9]+$/.test(skillId)) throw new SkillMemoValidationError('invalid skillId');
  if (typeof memo !== 'string') throw new SkillMemoValidationError('expected memo text');
  const text = memo.trim();
  if (text.length > SKILL_MEMO_MAX) throw new SkillMemoValidationError(`memo longer than ${SKILL_MEMO_MAX}`);
  if (!text) {
    await prisma.skillMemo.deleteMany({ where: { skillId } });
    return null;
  }
  return prisma.skillMemo.upsert({ where: { skillId }, create: { skillId, memo: text }, update: { memo: text } });
}
