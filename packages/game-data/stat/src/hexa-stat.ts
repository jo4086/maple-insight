/**
 * HEXA 스탯 레벨별 수치 (사용자 제공 표, 2026-12-29).
 * 원본: screenshots/manual/electron/screenshot-20261229-0057*.png
 *
 * - 메인 스탯과 부가 스탯은 4레벨까지 같고 5레벨부터 다르다.
 * - 크리티컬 데미지 · 보스 데미지 · 방어율 무시 · 데미지는 % 값, 공격력/마력 · 주스탯은 고정 값이다.
 * - 주스탯은 제논이면 올스탯, 데몬어벤져면 최대 HP 값을 따로 쓴다(hexaMainStatFor).
 * - 캐릭터 API의 /stat 결과에는 HEXA 스탯이 이미 들어 있다. 주스탯은 % 미적용 수치로 더해진다.
 */

/** 넥슨 API `character/hexamatrix-stat`의 main_stat_name · sub_stat_name 값 */
export const HEXA_STAT_NAMES = ['크리티컬 데미지 증가', '보스 데미지 증가', '방어율 무시 증가', '데미지 증가', '공격력 증가', '마력 증가', '주력 스탯 증가'] as const;

export type HexaStatName = (typeof HEXA_STAT_NAMES)[number];
export type HexaStatSlot = 'main' | 'sub';
export const HEXA_STAT_MAX_LEVEL = 10;

type HexaRow = {
  criticalDamage: number;
  bossDamage: number;
  ignoreDefense: number;
  damage: number;
  attackPower: number;
  mainStat: number;
  /** 제논 올스탯 */
  xenonAllStat: number;
  /** 데몬어벤져 최대 HP */
  demonAvengerHp: number;
};

const row = (
  criticalDamage: number,
  bossDamage: number,
  ignoreDefense: number,
  damage: number,
  attackPower: number,
  mainStat: number,
  xenonAllStat: number,
  demonAvengerHp: number,
): HexaRow => ({
  criticalDamage,
  bossDamage,
  ignoreDefense,
  damage,
  attackPower,
  mainStat,
  xenonAllStat,
  demonAvengerHp,
});

/** 메인 스탯 1~10레벨(인덱스 0 = 1레벨) */
export const hexaMainStatTable: readonly HexaRow[] = [
  row(0.35, 1, 1, 0.75, 5, 100, 66, 2100),
  row(0.7, 2, 2, 1.5, 10, 200, 132, 4200),
  row(1.05, 3, 3, 2.25, 15, 300, 198, 6300),
  row(1.4, 4, 4, 3, 20, 400, 264, 8400),
  row(2.1, 6, 6, 4.5, 30, 600, 396, 12600),
  row(2.8, 8, 8, 6, 40, 800, 528, 16800),
  row(3.5, 10, 10, 7.5, 50, 1000, 660, 21000),
  row(4.55, 13, 13, 9.75, 65, 1300, 858, 27300),
  row(5.6, 16, 16, 12, 80, 1600, 1056, 33600),
  row(7, 20, 20, 15, 100, 2000, 1320, 42000),
];

/** 부가 스탯 1~10레벨(인덱스 0 = 1레벨) */
export const hexaSubStatTable: readonly HexaRow[] = [
  row(0.35, 1, 1, 0.75, 5, 100, 66, 2100),
  row(0.7, 2, 2, 1.5, 10, 200, 132, 4200),
  row(1.05, 3, 3, 2.25, 15, 300, 198, 6300),
  row(1.4, 4, 4, 3, 20, 400, 264, 8400),
  row(1.75, 5, 5, 3.75, 25, 500, 330, 10500),
  row(2.1, 6, 6, 4.5, 30, 600, 396, 12600),
  row(2.45, 7, 7, 5.25, 35, 700, 462, 14700),
  row(2.8, 8, 8, 6, 40, 800, 528, 16800),
  row(3.15, 9, 9, 6.75, 45, 900, 594, 18900),
  row(3.5, 10, 10, 7.5, 50, 1000, 660, 21000),
];

const field: Record<Exclude<HexaStatName, '주력 스탯 증가'>, keyof HexaRow> = {
  '크리티컬 데미지 증가': 'criticalDamage',
  '보스 데미지 증가': 'bossDamage',
  '방어율 무시 증가': 'ignoreDefense',
  '데미지 증가': 'damage',
  '공격력 증가': 'attackPower',
  '마력 증가': 'attackPower',
};

export type HexaMainStatKind = 'default' | 'xenon' | 'demon-avenger';

/**
 * HEXA 스탯 한 줄의 수치. level 0이나 범위 밖이면 0.
 * 주력 스탯은 kind에 따라 주스탯 · 제논 올스탯 · 데몬어벤져 최대 HP 값을 돌려준다.
 */
export function hexaStatValue(name: HexaStatName, level: number, slot: HexaStatSlot, kind: HexaMainStatKind = 'default'): number {
  if (!Number.isInteger(level) || level < 1 || level > HEXA_STAT_MAX_LEVEL) return 0;
  const item = (slot === 'main' ? hexaMainStatTable : hexaSubStatTable)[level - 1];
  if (name === '주력 스탯 증가') return kind === 'xenon' ? item.xenonAllStat : kind === 'demon-avenger' ? item.demonAvengerHp : item.mainStat;
  return item[field[name]];
}

/** API 응답의 HEXA 스탯 코어 한 개 */
export type HexaStatCore = {
  main_stat_name: string | null;
  sub_stat_name_1: string | null;
  sub_stat_name_2: string | null;
  main_stat_level: number;
  sub_stat_level_1: number;
  sub_stat_level_2: number;
};

const isHexaStatName = (name: string | null): name is HexaStatName => !!name && (HEXA_STAT_NAMES as readonly string[]).includes(name);

/** 코어 여러 개를 스탯 이름별 합계로. 모르는 이름은 무시한다. */
export function hexaStatTotals(cores: readonly HexaStatCore[], kind: HexaMainStatKind = 'default'): Partial<Record<HexaStatName, number>> {
  const totals: Partial<Record<HexaStatName, number>> = {};
  const add = (name: string | null, level: number, slot: HexaStatSlot): void => {
    if (!isHexaStatName(name)) return;
    totals[name] = Math.round(((totals[name] ?? 0) + hexaStatValue(name, level, slot, kind)) * 100) / 100;
  };
  for (const core of cores) {
    add(core.main_stat_name, core.main_stat_level, 'main');
    add(core.sub_stat_name_1, core.sub_stat_level_1, 'sub');
    add(core.sub_stat_name_2, core.sub_stat_level_2, 'sub');
  }
  return totals;
}

/**
 * API `character/hexamatrix-stat` 응답에서 장착 중인 코어를 모두 모은다.
 * 코어는 character_hexa_stat_core, _2, _3, _4로 나뉘어 온다(첫 번째만 읽으면 값이 빠진다).
 */
export function hexaStatCoresOf(response: Record<string, unknown>): HexaStatCore[] {
  return ['', '_2', '_3', '_4'].flatMap((suffix) => {
    const cores = response['character_hexa_stat_core' + suffix];
    return Array.isArray(cores) ? (cores as HexaStatCore[]) : [];
  });
}
