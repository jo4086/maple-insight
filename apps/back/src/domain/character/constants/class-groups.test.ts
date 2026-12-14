import { describe, expect, it } from 'vitest';

import { getClassGroups } from './class-groups';

describe('getClassGroups', () => {
  it('하위 전직은 상위 노드의 직업군을 물려받는다', () => {
    expect(getClassGroups('히어로')).toEqual(['전사']);
    expect(getClassGroups('아처')).toEqual(['궁수']);
    expect(getClassGroups('에인션트 아처')).toEqual(['궁수']);
    expect(getClassGroups('패스파인더')).toEqual(['궁수']);
  });

  it('여러 직업군을 가진 직업은 모두 반환한다', () => {
    expect(getClassGroups('제논')).toEqual(['도적', '해적']);
  });

  it('직업군이 없는 초보자 직업과 모르는 이름은 빈 배열이다', () => {
    expect(getClassGroups('노블레스')).toEqual([]);
    expect(getClassGroups('없는 직업')).toEqual([]);
  });
});
