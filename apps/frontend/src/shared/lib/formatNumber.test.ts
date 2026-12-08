import { describe, expect, it } from 'vitest';

import { formatKoreanUnit, formatNumber } from './formatNumber';

describe('formatKoreanUnit', () => {
  it('억·만 단위로 나눠 표시한다', () => {
    expect(formatKoreanUnit(123456789)).toBe('1억 2345만 6789');
  });

  it('비어 있는 단위는 생략한다', () => {
    expect(formatKoreanUnit(100000000)).toBe('1억');
    expect(formatKoreanUnit(10005)).toBe('1만 5');
  });

  it('0과 음수를 처리한다', () => {
    expect(formatKoreanUnit(0)).toBe('0');
    expect(formatKoreanUnit(-20000)).toBe('-2만');
  });
});

describe('formatNumber', () => {
  it('천 단위 구분 기호를 넣는다', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
  });
});
