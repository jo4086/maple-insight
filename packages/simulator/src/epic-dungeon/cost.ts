import { requiredExpNumber } from '../level-exp/calculator';
import { epicBaseReward, epicDungeonRow } from './calculator';
import type { EpicDungeonId } from './types';

type PaidMode = 'x4' | 'x8';

/** 4배 · 8배 1회에 드는 메이플포인트(사용자 2027-01-02) */
export const epicDungeonMaplePoint: Record<EpicDungeonId, Record<PaidMode, number>> = {
  'high-mountain': { x4: 7500, x8: 30000 },
  'angler-company': { x4: 10000, x8: 40000 },
  'nightmare-paradise': { x4: 12500, x8: 50000 },
  'aurum-regis': { x4: 15000, x8: 60000 },
};

/** 모든 에픽 던전의 4배 · 8배가 주는 세라자드 주화 개수 */
export const epicDungeonCoins: Record<PaidMode, number> = { x4: 4, x8: 8 };

/** 세라자드 주화 1개 = 4천만 메소(사용자 2027-01-02) */
export const SCHERAZADE_COIN_MESO = 40_000_000;

/** 메소마켓 판매 수수료: 받는 포인트의 1% */
export const MESO_MARKET_SELL_FEE = 0.01;

/**
 * 1억 메소를 판매 가격(1억 메소당 포인트)으로 팔 때 실제로 받는 메이플포인트.
 * 수수료 = 판매 가격의 1%(소수점 버림). 예: 2,321 → 2,298, 2,327 → 2,304(인게임 확인 2027-01-02)
 */
export function mesoSellReceived(price: number, fee = MESO_MARKET_SELL_FEE): number {
  return price - Math.floor(price * fee + 1e-9);
}

export type EpicCostInput = {
  dungeon: EpicDungeonId;
  level: number;
  mode: PaidMode;
  /** 메소마켓 판매 가격: 1억 메소를 팔 때 1억 메소당 메이플포인트(예: 2,321). 수수료 1%를 빼고 계산한다 */
  mesoSellPrice: number;
  /** 주화 1개의 메소 가치. 기본 4천만 */
  coinMeso?: number;
  /** 기본 보상 증가 %(이벤트 등). 추가 4 · 8배에는 붙지 않아 추가분 계산에는 영향이 없다 */
  bonus?: number;
};

export type EpicCostResult = {
  /** 1억 메소를 팔아 실제로 받는 포인트(수수료 뺀 값) */
  receivedPer100m: number;
  maplePoint: number;
  /** 이 메포를 얻으려고 파는 메소 = 메포 / 실수령 포인트 × 1억 */
  maplePointMeso: number;
  coins: number;
  coinMeso: number;
  /** 실제 부담 메소 = 메포 환산 − 주화. 음수면 주화가 메포보다 비싸다 */
  netMeso: number;
  /** 기본 보상 대비 추가로 얻는 경험치(현재 레벨 필요 경험치 대비 %) = 기본 × 4 · 8 */
  extraGain: number;
  /** 추가 경험치(절대값) */
  extraExp: number | undefined;
  /** 추가 1%당 부담 메소 */
  mesoPerPercent: number;
  /** 추가 경험치 1조당 부담 메소 */
  mesoPerTrillionExp: number | undefined;
};

/**
 * 4배 · 8배의 자원 효율. 추가 경험치(기본 보상 대비 +4 · +8배)를 얻으려고 실제로 내는 메소를 본다.
 * 메포의 메소 가치는 메소를 팔아 메포를 얻는다고 보고, 판매 수수료 1%를 뺀 실수령 포인트로 환산한다.
 * 예: 악몽선경 Lv.280, 판매 가격 2,321(실수령 2,298) → 4배 12,500메포 = 5.44억 − 주화 1.6억 = 3.84억으로 +12.35%
 */
export function epicDungeonCost(input: EpicCostInput): EpicCostResult {
  if (!(input.mesoSellPrice > 0)) throw new Error('메소마켓 판매 가격(1억 메소당 메포)은 0보다 커야 합니다.');
  const row = epicDungeonRow(input.dungeon, input.level);
  if (!row) throw new Error(`Lv.${input.level}은 이 에픽 던전의 표에 없습니다.`);
  const maplePoint = epicDungeonMaplePoint[input.dungeon][input.mode];
  const receivedPer100m = mesoSellReceived(input.mesoSellPrice);
  const maplePointMeso = (maplePoint / receivedPer100m) * 1e8;
  const coins = epicDungeonCoins[input.mode];
  const coinMeso = coins * (input.coinMeso ?? SCHERAZADE_COIN_MESO);
  const netMeso = maplePointMeso - coinMeso;
  const extraGain = epicBaseReward(row) * (input.mode === 'x4' ? 4 : 8);
  const need = requiredExpNumber(input.level);
  const extraExp = need === undefined ? undefined : (extraGain / 100) * need;
  return {
    receivedPer100m,
    maplePoint,
    maplePointMeso,
    coins,
    coinMeso,
    netMeso,
    extraGain,
    extraExp,
    mesoPerPercent: netMeso / extraGain,
    mesoPerTrillionExp: extraExp === undefined ? undefined : netMeso / (extraExp / 1e12),
  };
}
