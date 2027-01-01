import { describe, expect, it } from 'vitest';

import { requiredExpNumber } from '../level-exp/calculator';
import { advancedCouponExp, advancedCouponsToLevelUp, advancedExpCoupon, useAdvancedCoupons } from './index';

describe('advanced exp coupon', () => {
  it('260 ~ 300, 41레벨', () => {
    expect(advancedExpCoupon.map(([lv]) => lv)).toEqual(Array.from({ length: 41 }, (_, i) => 260 + i));
    expect(advancedCouponExp(280)).toBe(773107000);
    expect(advancedCouponExp(259)).toBeUndefined();
  });

  it('출처 표의 1장 상승률 · 1,000장 기준과 같다(레벨 안에서)', () => {
    const table: [number, string, string][] = [
      [260, '0.0224', '22.42'],
      [270, '0.0102', '10.16'],
      [280, '0.0023', '2.30'],
      [290, '0.0004', '0.37'],
      [298, '0.0001', '0.11'],
    ];
    for (const [level, one, thousand] of table) {
      expect(useAdvancedCoupons(level, 0, 1).gain.toFixed(4)).toBe(one);
      expect(useAdvancedCoupons(level, 0, 1000).gain.toFixed(2)).toBe(thousand);
    }
  });

  it('레벨업하면 다음 장부터 다음 레벨 쿠폰 값으로 넘어가고, 남는 경험치도 넘긴다', () => {
    const need = requiredExpNumber(260)!;
    const toNext = advancedCouponsToLevelUp(260, 99);
    expect(toNext).toBe(Math.ceil((need * 0.01) / 388229000));
    const result = useAdvancedCoupons(260, 99, toNext + 10);
    const carried = (99 / 100) * need + toNext * 388229000 - need + 10 * 393816000;
    expect(result.level).toBe(261);
    expect(result.exp).toBe(toNext * 388229000 + 10 * 393816000);
    expect(result.percent).toBeCloseTo((carried / requiredExpNumber(261)!) * 100, 9);
    expect(result.gain).toBeCloseTo(1 + result.percent, 9);
    expect(result.left).toBe(0);
  });

  it('많이 쓰면 여러 레벨을 넘는다', () => {
    const result = useAdvancedCoupons(260, 0, 20000);
    expect(result.level).toBeGreaterThan(262);
    expect(result.used).toBe(20000);
  });

  it('표 밖 레벨 · 잘못된 입력은 막는다', () => {
    expect(() => useAdvancedCoupons(250, 0, 1)).toThrow();
    expect(() => useAdvancedCoupons(280, 100, 1)).toThrow();
    expect(() => useAdvancedCoupons(280, 0, 1.5)).toThrow();
  });
});
