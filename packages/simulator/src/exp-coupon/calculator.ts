import { requiredExpNumber } from '../level-exp/calculator';
import { advancedExpCoupon } from './data';

const couponByLevel = new Map(advancedExpCoupon);

/** 그 레벨에서 상급 EXP 쿠폰 1장의 경험치. 표에 없으면 undefined */
export function advancedCouponExp(level: number): number | undefined {
  return couponByLevel.get(level);
}

export type CouponResult = {
  /** 실제로 쓴 장수(표 끝에 닿으면 입력보다 적을 수 있다) */
  used: number;
  /** 얻은 경험치 합 */
  exp: number;
  level: number;
  percent: number;
  /** 시작 레벨 기준으로 오른 %(레벨업하면 100을 넘는다: 레벨 수 × 100 + 차이) */
  gain: number;
  /** 쿠폰 표(또는 필요 경험치 표)가 끝나 남은 장수 */
  left: number;
};

function check(level: number, percent: number, count: number): void {
  if (!(percent >= 0 && percent < 100)) throw new Error('현재 경험치는 0 이상 100 미만입니다.');
  if (!Number.isInteger(count) || count < 0) throw new Error('장수는 0 이상의 정수입니다.');
  if (advancedCouponExp(level) === undefined || requiredExpNumber(level) === undefined) {
    throw new Error(`Lv.${level}은 상급 EXP 쿠폰 표에 없습니다(260 ~ 300).`);
  }
}

/**
 * 상급 EXP 쿠폰을 count장 쓴다. 쿠폰 경험치는 쓰는 순간의 레벨을 따르므로, 레벨업하면 다음 장부터 다음 레벨 값으로 바뀐다.
 * 레벨업하는 장의 남는 경험치는 다음 레벨로 넘어간다.
 */
export function useAdvancedCoupons(level: number, percent: number, count: number): CouponResult {
  check(level, percent, count);
  let lv = level;
  let need: number | undefined = requiredExpNumber(lv)!;
  let current = (percent / 100) * need;
  let left = count;
  let exp = 0;
  let levelUps = 0;
  while (left > 0 && need !== undefined) {
    const per = advancedCouponExp(lv);
    if (per === undefined) break;
    const toNext = Math.max(1, Math.ceil((need - current) / per));
    if (toNext > left) {
      current += left * per;
      exp += left * per;
      left = 0;
      break;
    }
    current += toNext * per - need;
    exp += toNext * per;
    left -= toNext;
    lv++;
    levelUps++;
    need = requiredExpNumber(lv);
  }
  // 필요 경험치 표 끝(350)을 넘으면 0%로 둔다.
  const finalPercent = need === undefined ? 0 : (current / need) * 100;
  return {
    used: count - left,
    exp,
    level: lv,
    percent: finalPercent,
    gain: levelUps * 100 + finalPercent - percent,
    left,
  };
}

/** 지금 레벨 · %에서 다음 레벨까지 필요한 상급 EXP 쿠폰 장수 */
export function advancedCouponsToLevelUp(level: number, percent: number): number {
  check(level, percent, 0);
  const need = requiredExpNumber(level)!;
  return Math.ceil((need * (1 - percent / 100)) / advancedCouponExp(level)!);
}
