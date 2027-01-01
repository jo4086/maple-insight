import { addExp, expPercent } from '../level-exp/calculator';

/** 평일 · 일요일(+50%) · 스페셜 선데이(일요일 +50%에 +250% 더, 총 +300%) */
export type MonsterParkDay = 'weekday' | 'sunday' | 'special-sunday';

/**
 * 퇴장 경험치 배수(사용자 규칙 2027-01-01). 기본 경험치를 100%로 보고 증가분을 더한다.
 * 평일 1, 일요일 1.5, 스페셜 선데이 1 + 0.5 + 2.5 = 4. 이벤트 버프 n%는 어느 날이든 n/100을 더한다(50%면 1.5 · 2 · 4.5).
 */
export function monsterParkMultiplier(day: MonsterParkDay, eventBonus = 0): number {
  const sunday = day === 'weekday' ? 0 : 0.5;
  const special = day === 'special-sunday' ? 2.5 : 0;
  return 1 + sunday + special + eventBonus / 100;
}

export type MonsterParkInput = {
  level: number;
  /** 현재 경험치 % (0 ~ 100 미만) */
  percent: number;
  /** 던전 기본(고정) 퇴장 경험치 */
  baseExp: bigint | number;
  day: MonsterParkDay;
  eventBonus?: number;
};

/** 한 번 퇴장했을 때: 얻는 경험치 = 기본 × 배수, 현재 레벨 필요 경험치 대비 %, 결과 레벨 · % */
export function monsterParkReward(input: MonsterParkInput) {
  if (!(input.percent >= 0 && input.percent < 100)) throw new Error('현재 경험치는 0 이상 100 미만입니다.');
  const multiplier = monsterParkMultiplier(input.day, input.eventBonus);
  const exp = Number(input.baseExp) * multiplier;
  return {
    multiplier,
    exp,
    gain: expPercent(exp, input.level),
    ...addExp(input.level, input.percent, exp),
  };
}
