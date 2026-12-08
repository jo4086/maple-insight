import type { CharacterStat, StatItem } from '@maple/contracts';

/** 상단 요약에 노출하는 핵심 능력치 이름입니다. */
export const KEY_STAT_NAMES = ['보스 몬스터 데미지', '방어율 무시', '최종 데미지', '크리티컬 데미지', '데미지', '재사용 대기시간 감소 (%)'] as const;

const HIDDEN_STAT_NAMES = new Set(['전투력']);

export function findStat(stat: CharacterStat, statName: string): StatItem | undefined {
  return stat.finalStat.find((item) => item.statName === statName);
}

export function getCombatPower(stat: CharacterStat): number | null {
  return findStat(stat, '전투력')?.statValue ?? null;
}

export function getKeyStats(stat: CharacterStat): StatItem[] {
  return KEY_STAT_NAMES.map((name) => findStat(stat, name)).filter((item): item is StatItem => Boolean(item));
}

/** 전투력처럼 별도로 강조하는 값을 제외한 상세 능력치입니다. */
export function getDetailStats(stat: CharacterStat): StatItem[] {
  return stat.finalStat.filter((item) => !HIDDEN_STAT_NAMES.has(item.statName));
}

export function formatStatValue(item: StatItem): string {
  const value = item.statValue.toLocaleString('ko-KR');

  return item.statUnit ? `${value}${item.statUnit}` : value;
}
