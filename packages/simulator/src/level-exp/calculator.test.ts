import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { addExp, cumulativeExp, expPercent, formatKoreanExp, levelRequiredExp, requiredExp } from './index';

describe('level exp', () => {
  it('원본 표(docs/level-exp-table.md)의 필요 · 누적 경험치와 같다', () => {
    const table = readFileSync(resolve(__dirname, '../../docs/level-exp-table.md'), 'utf8');
    const rows = [...table.matchAll(/\|\s*(\d+)\s*→\s*\d+\s*\|\s*([\d,]+)\s*\|[^|]*\|\s*([\d,]+)\s*\|/g)];
    expect(rows).toHaveLength(levelRequiredExp.length);
    for (const [, level, need, total] of rows) {
      expect(requiredExp(Number(level))).toBe(BigInt(need.replaceAll(',', '')));
      expect(cumulativeExp(Number(level) + 1)).toBe(BigInt(total.replaceAll(',', '')));
    }
  });

  it('아르테리아 1회 = Lv.280 필요 경험치의 0.319%(사용자 계산)', () => {
    expect(requiredExp(280)).toBe(33647601750165n);
    expect(expPercent(107204032000n, 280).toFixed(3)).toBe('0.319');
  });

  it('100%를 넘으면 다음 레벨로 넘긴다', () => {
    const need = Number(requiredExp(280));
    const result = addExp(280, 90, need * 0.2);
    expect(result.level).toBe(281);
    expect(result.percent).toBeCloseTo((need * 0.1 * 100) / Number(requiredExp(281)), 6);
  });

  it('조 · 억 단위로 적는다', () => {
    expect(formatKoreanExp(2390130000000n)).toBe('2조 3,901억');
    expect(formatKoreanExp(107204032000n)).toBe('1,072억 403만');
    expect(formatKoreanExp(9999)).toBe('9,999');
  });
});
