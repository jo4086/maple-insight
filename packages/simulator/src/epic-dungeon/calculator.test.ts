import { describe, expect, it } from 'vitest';

import { bestEpicDungeon, epicDungeons, epicReward } from './index';

describe('epic dungeon', () => {
  it('표: 던전마다 입장 레벨 ~ 299, 4배 ≈ 기본 × 5 · 8배 ≈ 기본 × 9', () => {
    for (const dungeon of epicDungeons) {
      expect(dungeon.rows.map((r) => r[0])).toEqual(Array.from({ length: 300 - dungeon.minLevel }, (_, i) => dungeon.minLevel + i));
      for (const [, base, x4, x8] of dungeon.rows) {
        expect(Math.abs(x4 - base * 5)).toBeLessThan(0.005);
        expect(Math.abs(x8 - base * 9)).toBeLessThan(0.01);
      }
    }
  });

  it('보너스는 기본 보상에만 붙는다(외부 계산기 Lv.280 악몽선경 130%)', () => {
    const input = { dungeon: 'nightmare-paradise', level: 280, percent: 51.351, bonus: 130 } as const;
    // 얻는 양 = 기본 × (bonus + 100 · 500 · 900) / 100. 외부 계산기: +7.104 · +19.457 · +31.811
    expect(Math.abs(epicReward({ ...input, mode: 'base' }).gain - 7.104)).toBeLessThan(0.001);
    // 절대 경험치: 외부 계산기 「2조 3,901억」
    expect(Math.floor(epicReward({ ...input, mode: 'base' }).exp! / 1e8)).toBe(23901);
    expect(Math.abs(epicReward({ ...input, mode: 'x4' }).gain - 19.457)).toBeLessThan(0.001);
    expect(Math.abs(epicReward({ ...input, mode: 'x8' }).gain - 31.811)).toBeLessThan(0.001);
    expect(epicReward({ ...input, mode: 'base' }).percent).toBeCloseTo(58.455, 2);
    expect(epicReward({ ...input, mode: 'x8' }).percent).toBeCloseTo(83.162, 2);
  });

  it('100%를 넘으면 필요 경험치 표로 다음 레벨에 넘기고, 표가 없으면 초과분을 돌려준다', () => {
    const input = { dungeon: 'high-mountain', level: 260, percent: 90, mode: 'base' } as const;
    const none = epicReward({ ...input, requiredExp: () => undefined });
    expect(none).toMatchObject({ level: 260, percent: 100, exp: undefined });
    // 기본 = 135.578 / 9 = 15.0642
    expect(none.overflow).toBeCloseTo(5.0642, 3);
    // 기본은 레벨 경험치 표로 넘긴다
    expect(epicReward(input)).toMatchObject({ level: 261, overflow: 0 });
    const doubled = epicReward({ ...input, requiredExp: (level) => (level === 260 ? 100 : 200) });
    expect(doubled.level).toBe(261);
    expect(doubled.percent).toBeCloseTo(2.5321, 3);
  });

  it('레벨에 맞는 가장 높은 던전을 고른다', () => {
    expect(bestEpicDungeon(265)?.id).toBe('high-mountain');
    expect(bestEpicDungeon(285)?.id).toBe('nightmare-paradise');
    expect(bestEpicDungeon(295)?.id).toBe('aurum-regis');
    expect(bestEpicDungeon(300)).toBeUndefined();
  });
});
