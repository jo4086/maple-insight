export type EpicDungeonId = 'high-mountain' | 'angler-company' | 'nightmare-paradise' | 'aurum-regis';

/** [레벨, 기본 %, 4배 %, 8배 %] */
export type EpicDungeonRow = readonly [level: number, base: number, x4: number, x8: number];

export type EpicDungeon = {
  id: EpicDungeonId;
  name: string;
  /** 입장 가능 레벨 */
  minLevel: number;
  rows: readonly EpicDungeonRow[];
};

/** 보상 단계: 기본 · 4배(추가 4배) · 8배(추가 8배) */
export type EpicRewardMode = 'base' | 'x4' | 'x8';
