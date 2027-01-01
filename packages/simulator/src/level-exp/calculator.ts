import { levelRequiredExp, MAX_EXP_LEVEL } from './data';

/** 레벨에서 다음 레벨까지 필요한 경험치. 표에 없으면 undefined */
export function requiredExp(level: number): bigint | undefined {
  return Number.isInteger(level) && level >= 1 && level <= MAX_EXP_LEVEL ? levelRequiredExp[level - 1] : undefined;
}

/** Number로(비율 계산용). 300레벨 이후도 비율 오차는 무시할 만하다. */
export function requiredExpNumber(level: number): number | undefined {
  const exp = requiredExp(level);
  return exp === undefined ? undefined : Number(exp);
}

/** 1레벨 0%에서 이 레벨 0%까지의 누적 경험치 */
export function cumulativeExp(level: number): bigint {
  let sum = 0n;
  for (let lv = 1; lv < level && lv <= MAX_EXP_LEVEL; lv++) sum += levelRequiredExp[lv - 1];
  return sum;
}

/** 경험치가 그 레벨 필요 경험치의 몇 %인지 */
export function expPercent(exp: bigint | number, level: number): number {
  const need = requiredExpNumber(level);
  if (!need) throw new Error(`Lv.${level} 필요 경험치가 표에 없습니다.`);
  return (Number(exp) / need) * 100;
}

export type ExpProgress = { level: number; percent: number };

/**
 * 현재 레벨 · %에 경험치를 더한다. 100%를 넘으면 다음 레벨로 넘긴다(여러 레벨도).
 * 350레벨(표 끝)에 닿으면 350 · 0%에서 멈춘다.
 */
export function addExp(level: number, percent: number, exp: bigint | number): ExpProgress {
  let need = requiredExpNumber(level);
  if (!need) throw new Error(`Lv.${level} 필요 경험치가 표에 없습니다.`);
  let rest = (percent / 100) * need + Number(exp);
  let lv = level;
  while (need !== undefined && rest >= need) {
    rest -= need;
    lv++;
    need = requiredExpNumber(lv);
  }
  return need === undefined ? { level: lv, percent: 0 } : { level: lv, percent: (rest / need) * 100 };
}

const units: [bigint, string][] = [
  [10n ** 16n, '경'],
  [10n ** 12n, '조'],
  [10n ** 8n, '억'],
  [10n ** 4n, '만'],
];

/** 큰 경험치를 「2조 3,901억」처럼 위의 두 단위까지 적는다(아래는 버림). */
export function formatKoreanExp(exp: bigint | number): string {
  let value = typeof exp === 'bigint' ? exp : BigInt(Math.floor(exp));
  if (value < 10000n) return value.toLocaleString('ko-KR');
  const parts: string[] = [];
  for (const [size, name] of units) {
    if (value < size) continue;
    parts.push((value / size).toLocaleString('ko-KR') + name);
    value %= size;
    if (parts.length === 2) break;
  }
  return parts.join(' ');
}
