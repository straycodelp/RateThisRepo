import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { type ScoreCategory } from '@/interfaces/analysis.interface';
import { MethodologyCard } from '@/ui/components/metrics/cards/MethodologyCard';

const category = (name: string, score: string, weight?: number): ScoreCategory => ({
  description: '',
  name,
  score,
  ...(weight === undefined ? {} : { weight }),
});

describe('MethodologyCard', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const text = (card: MethodologyCard) => card.getElement().textContent ?? '';
  const shares = (card: MethodologyCard) =>
    [...text(card).matchAll(/\((\d+(?:\.\d+)?)%\)/g)].map(m => parseFloat(m[1] ?? '0'));

  it('shows 20% per category with the default weights', () => {
    const card = new MethodologyCard(
      ['Popularity', 'Activity', 'Community', 'Maintenance', 'Documentation'].map(n =>
        category(n, '10.00', 20)
      )
    );
    expect(shares(card)).toEqual([20, 20, 20, 20, 20]);
    expect(text(card)).toContain('every measurable category counts equally');
  });

  it('marks unmeasurable categories and keeps the other shares summing to 100', () => {
    const card = new MethodologyCard([
      category('Popularity', '15.20', 25),
      category('Activity', '17.10', 25),
      category('Community', '13.40', 25),
      category('Maintenance', 'N/A'),
      category('Documentation', '18.00', 25),
    ]);

    expect(text(card)).toContain('Maintenance (not measurable)');
    expect(shares(card).reduce((a, b) => a + b, 0)).toBe(100);
    expect(text(card)).toContain('Categories without data are left out');
  });

  it('names custom weights', () => {
    const card = new MethodologyCard([category('Maintenance', '10.00', 30)], {
      isDefault: false,
      label: 'Production dependency',
    });
    expect(text(card)).toContain('Production dependency');
    expect(text(card)).toContain('Maintenance (30%)');
  });

  it('describes popularity as stars only (forks belong to community)', () => {
    const card = new MethodologyCard();
    expect(text(card)).toMatch(/Popularity \(20%\) - Stars/);
    expect(text(card)).toMatch(/Community \(20%\) - Number of contributors, forks/);
  });
});
