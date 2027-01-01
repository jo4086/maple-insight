import { describe, expect, it } from 'vitest';

import { monsterParkDungeonFor, monsterParkDungeons, monsterParkMultiplier, monsterParkReward } from './index';

describe('monster park', () => {
  it('배수: 평일 1 · 일요일 1.5 · 스페셜 선데이 4, 이벤트 50%면 1.5 · 2 · 4.5', () => {
    expect(['weekday', 'sunday', 'special-sunday'].map((d) => monsterParkMultiplier(d as never))).toEqual([1, 1.5, 4]);
    expect(['weekday', 'sunday', 'special-sunday'].map((d) => monsterParkMultiplier(d as never, 50))).toEqual([1.5, 2, 4.5]);
  });

  it('지역 18곳, 경험치 오름차순(소멸의 여로 ~ 기어드락)', () => {
    expect(monsterParkDungeons).toHaveLength(18);
    expect(monsterParkDungeons.map((d) => d.exp)).toEqual([...monsterParkDungeons.map((d) => d.exp)].sort((a, b) => (a < b ? -1 : 1)));
    expect(monsterParkDungeons.find((d) => d.name === '아르테리아')?.exp).toBe(107204032000n);
  });

  it('레벨 구간은 200 ~ 299를 빈틈없이 나누고, 레벨에 맞는 지역을 고른다', () => {
    monsterParkDungeons.forEach((d, i) => {
      expect(d.minLevel).toBe(i === 0 ? 200 : monsterParkDungeons[i - 1].maxLevel + 1);
    });
    expect(monsterParkDungeons.at(-1)?.maxLevel).toBe(299);
    expect(monsterParkDungeonFor(282)?.name).toBe('아르테리아');
    expect(monsterParkDungeonFor(224)?.name).toBe('레헬른');
    expect(monsterParkDungeonFor(300)).toBeUndefined();
  });

  it('아르테리아 Lv.280: 0.319 · 0.478 · 1.274%(사용자 계산)', () => {
    const input = { level: 280, percent: 0, baseExp: 107204032000n } as const;
    expect(monsterParkReward({ ...input, day: 'weekday' }).gain.toFixed(3)).toBe('0.319');
    expect(monsterParkReward({ ...input, day: 'sunday' })).toMatchObject({ exp: 160806048000 });
    expect(monsterParkReward({ ...input, day: 'sunday' }).gain.toFixed(3)).toBe('0.478');
    expect(monsterParkReward({ ...input, day: 'special-sunday' })).toMatchObject({ exp: 428816128000 });
    expect(monsterParkReward({ ...input, day: 'special-sunday' }).gain.toFixed(3)).toBe('1.274');
  });
});
