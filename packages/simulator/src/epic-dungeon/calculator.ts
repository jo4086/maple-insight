import { requiredExpNumber } from '../level-exp/calculator';
import { epicDungeons } from './data';
import type { EpicDungeon, EpicDungeonId, EpicDungeonRow, EpicRewardMode } from './types';

/** 기본 보상의 몇 배인지: 기본 1, 4배 = 1 + 4, 8배 = 1 + 8 */
export const epicRewardMultiplier: Record<EpicRewardMode, number> = { base: 1, x4: 5, x8: 9 };

/**
 * 반올림 전 기본 보상에 가까운 값. 표는 소수 셋째 자리 반올림이라 가장 큰 8배 값을 9로 나누면 한 자리 더 정확하다.
 * 예: 악몽선경 280 기본 3.088, 8배 27.796 / 9 = 3.08844
 */
export function epicBaseReward(row: EpicDungeonRow): number {
  return row[3] / 9;
}

export function findEpicDungeon(id: EpicDungeonId): EpicDungeon {
  const dungeon = epicDungeons.find((d) => d.id === id);
  if (!dungeon) throw new Error(`Unknown epic dungeon: ${id}`);
  return dungeon;
}

export function epicDungeonRow(id: EpicDungeonId, level: number): EpicDungeonRow | undefined {
  return findEpicDungeon(id).rows.find((row) => row[0] === level);
}

/** 레벨에 맞는 던전 중 입장 레벨이 가장 높은 곳(기본 효율이 가장 높다) */
export function bestEpicDungeon(level: number): EpicDungeon | undefined {
  return [...epicDungeons].filter((d) => d.rows.some((row) => row[0] === level)).sort((a, b) => b.minLevel - a.minLevel)[0];
}

export type EpicRewardInput = {
  dungeon: EpicDungeonId;
  level: number;
  /** 현재 경험치 % (0 ~ 100 미만) */
  percent: number;
  mode: EpicRewardMode;
  /** 기본 보상에만 더해지는 증가량 %(이벤트 · 러스티의 증기 엔진 · 레벨 달성 혜택 등). 130이면 기본 보상 × 2.3 */
  bonus?: number;
  /**
   * 레벨별 필요 경험치. 기본은 레벨 경험치 표(level-exp). 100%를 넘는 초과분을 다음 레벨로 넘기고,
   * 값이 없으면(표 밖) 초과분을 overflow로 돌려준다.
   */
  requiredExp?: (level: number) => number | undefined;
};

export type EpicRewardResult = {
  /** 얻는 경험치(현재 레벨 필요 경험치 대비 %) */
  gain: number;
  /** 얻는 경험치(절대값) = gain% × 현재 레벨 필요 경험치. 필요 경험치를 모르면 undefined */
  exp: number | undefined;
  level: number;
  percent: number;
  /** 필요 경험치 표가 없어 넘기지 못한 초과분 %(현재 레벨 기준). 없으면 0 */
  overflow: number;
};

/**
 * 한 번 클리어했을 때의 결과. 얻는 양 = 기본 × (배수 + bonus / 100) = 기본 × (bonus + 100 · 500 · 900) / 100.
 * 기본 보상 증가(이벤트 등)는 기본 보상에만 붙고 추가 4 · 8배에는 붙지 않는다(사용자 2027-01-01).
 * 예: Lv.280 악몽선경 4배, 이벤트 130% → 3.08844 × 6.3 = 19.457%(외부 계산기 19.457%)
 */
export function epicReward(input: EpicRewardInput): EpicRewardResult {
  const row = epicDungeonRow(input.dungeon, input.level);
  if (!row) throw new Error(`${findEpicDungeon(input.dungeon).name}: Lv.${input.level} 보상이 표에 없습니다.`);
  if (!(input.percent >= 0 && input.percent < 100)) throw new Error('현재 경험치는 0 이상 100 미만입니다.');
  const gain = epicBaseReward(row) * (epicRewardMultiplier[input.mode] + (input.bonus ?? 0) / 100);
  const requiredExp = input.requiredExp ?? requiredExpNumber;
  const need = requiredExp(input.level);
  let level = input.level;
  let percent = input.percent + gain;
  let overflow = 0;
  while (percent >= 100) {
    const now = requiredExp(level);
    const next = requiredExp(level + 1);
    if (!now || !next) {
      overflow = percent - 100;
      percent = 100;
      break;
    }
    percent = ((percent - 100) * now) / next;
    level++;
  }
  return { gain, exp: need === undefined ? undefined : (gain / 100) * need, level, percent, overflow };
}
