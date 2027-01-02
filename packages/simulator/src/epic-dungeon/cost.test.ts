import { describe, expect, it } from 'vitest';

import { epicDungeonCost, epicDungeonMaplePoint, mesoSellReceived } from './index';

describe('epic dungeon cost', () => {
  it('메포: 던전마다 4배 · 8배', () => {
    expect(epicDungeonMaplePoint['high-mountain']).toEqual({ x4: 7500, x8: 30000 });
    expect(epicDungeonMaplePoint['aurum-regis']).toEqual({ x4: 15000, x8: 60000 });
  });

  it('판매 수수료 1%(소수점 버림): 2,321 → 2,298, 2,327 → 2,304 (인게임)', () => {
    expect(mesoSellReceived(2321)).toBe(2298);
    expect(mesoSellReceived(2327)).toBe(2304);
    expect(mesoSellReceived(2300)).toBe(2277);
  });

  it('악몽선경 Lv.280, 판매 가격 2,321: 메포 환산(실수령 2,298) − 주화 = 실제 부담', () => {
    const base = { dungeon: 'nightmare-paradise', level: 280, mesoSellPrice: 2321 } as const;
    const x4 = epicDungeonCost({ ...base, mode: 'x4' });
    expect(x4.receivedPer100m).toBe(2298);
    expect(x4.maplePointMeso).toBeCloseTo((12500 / 2298) * 1e8, 0);
    expect(x4.coinMeso).toBe(160_000_000);
    expect(x4.netMeso / 1e8).toBeCloseTo(12500 / 2298 - 1.6, 6);
    // 추가 경험치 = 기본(27.796 / 9) × 4
    expect(x4.extraGain).toBeCloseTo((27.796 / 9) * 4, 9);
    const x8 = epicDungeonCost({ ...base, mode: 'x8' });
    expect(x8.coinMeso).toBe(320_000_000);
    expect(x8.netMeso / 1e8).toBeCloseTo(50000 / 2298 - 3.2, 6);
    // 4배가 추가 경험치 1%당 훨씬 싸다
    expect(x4.mesoPerPercent).toBeLessThan(x8.mesoPerPercent / 2);
    expect(x4.mesoPerTrillionExp).toBeCloseTo(x4.netMeso / (x4.extraExp! / 1e12), 6);
  });

  it('시세 · 표 밖 레벨은 막는다', () => {
    expect(() => epicDungeonCost({ dungeon: 'aurum-regis', level: 280, mode: 'x4', mesoSellPrice: 2321 })).toThrow();
    expect(() => epicDungeonCost({ dungeon: 'aurum-regis', level: 290, mode: 'x4', mesoSellPrice: 0 })).toThrow();
  });
});
