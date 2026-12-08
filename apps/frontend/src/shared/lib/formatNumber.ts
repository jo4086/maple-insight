const KOREAN_UNITS = [
  { value: 1_0000_0000_0000, label: '조' },
  { value: 1_0000_0000, label: '억' },
  { value: 1_0000, label: '만' },
] as const;

export function formatNumber(value: number): string {
  return value.toLocaleString('ko-KR');
}

/**
 * 큰 수를 게임에서 쓰는 한국어 단위로 표시합니다.
 * @example formatKoreanUnit(123456789) // '1억 2345만 6789'
 */
export function formatKoreanUnit(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (value === 0) return '0';

  const sign = value < 0 ? '-' : '';
  let rest = Math.floor(Math.abs(value));
  const parts: string[] = [];

  for (const unit of KOREAN_UNITS) {
    const count = Math.floor(rest / unit.value);

    if (count > 0) {
      parts.push(`${count}${unit.label}`);
      rest %= unit.value;
    }
  }

  if (rest > 0) parts.push(String(rest));

  return sign + parts.join(' ');
}
