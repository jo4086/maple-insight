import { describe, expect, it } from 'vitest';

import { calcSkillDelay } from './skill-delay';

describe('calcSkillDelay', () => {
  it('applies the default attack speed and rounds up to 30ms', () => {
    expect(calcSkillDelay(1380)).toBe(1050);
  });

  it('rounds up instead of to nearest', () => {
    expect(calcSkillDelay(660)).toBe(510);
    expect(calcSkillDelay(450)).toBe(360);
  });

  it('applies the supplied attack speed', () => {
    expect(calcSkillDelay(600, 0)).toBe(390);
  });
});
