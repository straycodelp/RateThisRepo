import { describe, expect, it } from 'vitest';

import { type ContributorData } from '@/interfaces/repository.interface';
import { BusFactorCalculator } from '@/utils/bus-factor';

const contributors = (...counts: number[]): ContributorData[] =>
  counts.map((contributions, i) => ({ contributions, id: i, login: `user${i}` }));

describe('BusFactorCalculator', () => {
  it('returns 1 when there are no contributors', () => {
    expect(BusFactorCalculator.calculate([])).toBe(1);
  });

  it('returns 1 when a single person wrote most of the code', () => {
    expect(BusFactorCalculator.calculate(contributors(90, 5, 5))).toBe(1);
  });

  it('counts how many contributors cover 80% of contributions', () => {
    expect(BusFactorCalculator.calculate(contributors(40, 40, 10, 10))).toBe(2);
    expect(BusFactorCalculator.calculate(contributors(30, 30, 30, 10))).toBe(3);
  });

  it('caps the result at 4', () => {
    expect(
      BusFactorCalculator.calculate(contributors(10, 10, 10, 10, 10, 10, 10, 10, 10, 10))
    ).toBe(4);
  });

  it('gives at least 2 to projects with five or more contributors', () => {
    expect(BusFactorCalculator.calculate(contributors(95, 1, 1, 1, 1))).toBe(2);
  });

  it('does not depend on the input order', () => {
    expect(BusFactorCalculator.calculate(contributors(10, 10, 40, 40))).toBe(2);
  });
});
