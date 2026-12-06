import { describe, expect, it } from 'vitest';

import { type AnalysisResult, type ScoreCategory } from '@/interfaces/analysis.interface';
import {
  applyWeights,
  DEFAULT_WEIGHTS,
  findPresetId,
  MAX_WEIGHT,
  normalizeWeights,
  WEIGHT_PRESETS,
  weightedTotal,
  weightShares,
} from '@/utils/score-weights';

const category = (name: string, score: number): ScoreCategory => ({
  description: `${name} description`,
  name,
  score: score.toFixed(2),
});

const result = (scores: [number, number, number, number, number]): AnalysisResult =>
  ({
    categories: [
      category('Popularity', scores[0]),
      category('Activity', scores[1]),
      category('Community', scores[2]),
      category('Maintenance', scores[3]),
      category('Documentation', scores[4]),
    ],
    repoName: 'o/r',
    score: scores.reduce((a, b) => a + b, 0).toFixed(2),
  }) as unknown as AnalysisResult;

describe('normalizeWeights', () => {
  it('returns the defaults for missing or invalid input', () => {
    expect(normalizeWeights(undefined)).toEqual(DEFAULT_WEIGHTS);
    expect(normalizeWeights('nope')).toEqual(DEFAULT_WEIGHTS);
  });

  it('clamps and rounds values, filling missing categories with the default', () => {
    expect(normalizeWeights({ activity: 9, community: -2, popularity: 2.6 })).toEqual({
      ...DEFAULT_WEIGHTS,
      activity: MAX_WEIGHT,
      community: 0,
      popularity: 3,
    });
  });

  it('falls back to the defaults when every weight is zero', () => {
    const zeros = { activity: 0, community: 0, documentation: 0, maintenance: 0, popularity: 0 };
    expect(normalizeWeights(zeros)).toEqual(DEFAULT_WEIGHTS);
  });

  it('ignores non-numeric values', () => {
    expect(normalizeWeights({ activity: '5' }).activity).toBe(DEFAULT_WEIGHTS.activity);
  });
});

describe('weightShares', () => {
  it('converts weights into percentages that sum to 100', () => {
    const shares = weightShares({ ...DEFAULT_WEIGHTS, maintenance: 3 });
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
    expect(shares.maintenance).toBeCloseTo(3 * shares.activity, 5);
  });

  it('gives 20% to each category by default', () => {
    expect(Object.values(weightShares(DEFAULT_WEIGHTS))).toEqual([20, 20, 20, 20, 20]);
  });
});

describe('weightedTotal', () => {
  const scores = { activity: 10, community: 5, documentation: 20, maintenance: 0, popularity: 15 };

  it('matches the plain sum with equal weights', () => {
    expect(weightedTotal(scores, DEFAULT_WEIGHTS)).toBeCloseTo(50, 5);
  });

  it('only counts categories with non-zero weight', () => {
    const onlyDocs = { activity: 0, community: 0, documentation: 1, maintenance: 0, popularity: 0 };
    expect(weightedTotal(scores, onlyDocs)).toBeCloseTo(100, 5);
  });

  it('stays within 0..100', () => {
    const max = { activity: 20, community: 20, documentation: 20, maintenance: 20, popularity: 20 };
    expect(weightedTotal(max, { ...DEFAULT_WEIGHTS, maintenance: 5 })).toBeCloseTo(100, 5);
  });
});

describe('findPresetId', () => {
  it('recognises every preset', () => {
    for (const [id, preset] of Object.entries(WEIGHT_PRESETS)) {
      expect(findPresetId(preset.weights)).toBe(id);
    }
  });

  it('returns custom for other combinations', () => {
    expect(findPresetId({ ...DEFAULT_WEIGHTS, popularity: 0 })).toBe('custom');
  });
});

describe('applyWeights', () => {
  const analysis = result([10, 20, 0, 5, 15]);

  it('leaves the score unchanged with the default weights', () => {
    const weighted = applyWeights(analysis, DEFAULT_WEIGHTS);
    expect(weighted.score).toBe('50.00');
    expect(weighted.weighting).toEqual({ isDefault: true, label: 'Balanced' });
  });

  it('recomputes the score and annotates categories without mutating the input', () => {
    const weighted = applyWeights(analysis, { ...DEFAULT_WEIGHTS, popularity: 0 });

    // (20 + 0 + 5 + 15) / 80 * 100
    expect(weighted.score).toBe('50.00');
    expect(weighted.categories.find(c => c.name === 'Popularity')?.weight).toBe(0);
    expect(weighted.categories.find(c => c.name === 'Activity')?.weight).toBe(25);
    expect(weighted.weighting).toEqual({ isDefault: false, label: 'Custom weights' });

    expect(analysis.categories[0]?.weight).toBeUndefined();
    expect(analysis.score).toBe('50.00');
  });

  it('uses the preset label when weights match a preset', () => {
    const weighted = applyWeights(analysis, WEIGHT_PRESETS.dependency.weights);
    expect(weighted.weighting?.label).toBe(WEIGHT_PRESETS.dependency.label);
    expect(weighted.score).not.toBe('50.00');
  });

  it('leaves unmeasurable categories out of the total and the shares', () => {
    const withUnknown = {
      ...analysis,
      categories: analysis.categories.map(c =>
        c.name === 'Maintenance' ? { ...c, score: 'N/A' } : c
      ),
    } as AnalysisResult;

    const weighted = applyWeights(withUnknown, WEIGHT_PRESETS.dependency.weights);

    // dependency weights without maintenance: popularity 1, activity 2, community 2, docs 2
    // (10*1 + 20*2 + 0*2 + 15*2) / (20 * 7) * 100
    expect(weighted.score).toBe('57.14');
    const maintenance = weighted.categories.find(c => c.name === 'Maintenance');
    expect(maintenance?.weight).toBeUndefined();
    expect(maintenance?.score).toBe('N/A');
    const shares = weighted.categories.map(c => c.weight ?? 0).reduce((a, b) => a + b, 0);
    expect(shares).toBeCloseTo(100, 0);
  });

  it('returns N/A when no category is measurable with the chosen weights', () => {
    const onlyMaintenance = {
      ...DEFAULT_WEIGHTS,
      activity: 0,
      community: 0,
      documentation: 0,
      maintenance: 1,
      popularity: 0,
    };
    const withUnknown = {
      ...analysis,
      categories: analysis.categories.map(c =>
        c.name === 'Maintenance' ? { ...c, score: 'N/A' } : c
      ),
    } as AnalysisResult;
    expect(applyWeights(withUnknown, onlyMaintenance).score).toBe('N/A');
  });

  it('keeps the inactivity adjustment when weights change', () => {
    const inactive = { ...analysis, inactivityFactor: 0.5 } as AnalysisResult;
    expect(applyWeights(inactive, DEFAULT_WEIGHTS).score).toBe('25.00');
  });

  it('treats unknown categories as zero rather than failing', () => {
    const partial = {
      ...analysis,
      categories: [category('Popularity', 20)],
    } as AnalysisResult;
    expect(applyWeights(partial, DEFAULT_WEIGHTS).score).toBe('20.00');
  });

  it('keeps a repository that is not rated (a copy of another) without a total', () => {
    const copy = { ...analysis, notRated: 'Copy of o/r', score: 'N/A' } as AnalysisResult;
    expect(applyWeights(copy, DEFAULT_WEIGHTS).score).toBe('N/A');
  });
});
