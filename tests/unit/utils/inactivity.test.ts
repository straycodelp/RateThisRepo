import { describe, expect, it } from 'vitest';

import { describeInactivity, inactivityFactor } from '@/utils/inactivity';

describe('inactivityFactor', () => {
  it.each([
    [0, 1],
    [191, 1], // vercel/ms: a stable, finished library is not penalized
    [365, 1],
    [547.5, 0.75], // halfway between 1 and 2 years
    [730, 0.5],
    [836, 0.5], // request/request
    [2074, 0.5], // floor
  ])('%s days without a push -> x%s', (days, expected) => {
    expect(inactivityFactor(days, false)).toBeCloseTo(expected, 5);
  });

  it('decreases monotonically between 1 and 2 years', () => {
    const factors = [365, 400, 500, 600, 700, 730].map(d => inactivityFactor(d, false));
    for (let i = 1; i < factors.length; i++) {
      expect(factors[i]).toBeLessThan(factors[i - 1] ?? Infinity);
    }
  });

  it('applies the floor immediately to archived repositories', () => {
    expect(inactivityFactor(1, true)).toBe(0.5);
    expect(inactivityFactor(1425, true)).toBe(0.5);
  });

  it('treats invalid input as no penalty', () => {
    expect(inactivityFactor(Number.NaN, false)).toBe(1);
    expect(inactivityFactor(-5, false)).toBe(1);
  });
});

describe('describeInactivity', () => {
  it('returns nothing when there is no adjustment', () => {
    expect(describeInactivity(1, 10, false)).toBeNull();
  });

  it('explains archived repositories', () => {
    expect(describeInactivity(0.5, 1425, true)).toBe(
      'Adjusted for inactivity (×0.50): the repository is archived'
    );
  });

  it('explains long periods without code changes in years or months', () => {
    expect(describeInactivity(0.5, 836, false)).toBe(
      'Adjusted for inactivity (×0.50): no code changes for 2 years'
    );
    expect(describeInactivity(0.84, 480, false)).toBe(
      'Adjusted for inactivity (×0.84): no code changes for 15 months'
    );
  });
});
