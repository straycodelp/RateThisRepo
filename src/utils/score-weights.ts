import { type AnalysisResult } from '@/interfaces/analysis.interface';

import { CATEGORY_MAX } from './score-calculator';

/**
 * Category weights: how much each category counts towards the total score.
 * Weights are relative importances (0..MAX_WEIGHT); the total always stays out of 100.
 * Pure functions: the stored analysis is never modified.
 */

export const CATEGORY_KEYS = [
  'popularity',
  'activity',
  'community',
  'maintenance',
  'documentation',
] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];
export type PresetId = 'balanced' | 'dependency' | 'learning' | 'trending';
export type ScoreWeights = Record<CategoryKey, number>;

export interface WeightPreset {
  description: string;
  label: string;
  weights: ScoreWeights;
}

export const MIN_WEIGHT = 0;
export const MAX_WEIGHT = 5;

export const DEFAULT_WEIGHTS: ScoreWeights = {
  activity: 1,
  community: 1,
  documentation: 1,
  maintenance: 1,
  popularity: 1,
};

export const WEIGHT_PRESETS: Record<PresetId, WeightPreset> = {
  balanced: {
    description: 'Every category counts the same (default).',
    label: 'Balanced',
    weights: DEFAULT_WEIGHTS,
  },
  dependency: {
    description: 'Choosing a library to depend on: maintenance, activity and community first.',
    label: 'Production dependency',
    weights: { activity: 2, community: 2, documentation: 2, maintenance: 3, popularity: 1 },
  },
  learning: {
    description: 'Studying a project: documentation matters most.',
    label: 'Learning resource',
    weights: { activity: 1, community: 1, documentation: 3, maintenance: 1, popularity: 1 },
  },
  trending: {
    description: 'Spotting rising projects: popularity and activity first.',
    label: 'Trend watch',
    weights: { activity: 3, community: 1, documentation: 1, maintenance: 1, popularity: 3 },
  },
};

const CUSTOM_LABEL = 'Custom weights';

/**
 * Return a copy of the analysis with the score recomputed from category
 * scores and each category annotated with its share of the total
 */
export function applyWeights(analysis: AnalysisResult, weights: ScoreWeights): AnalysisResult {
  const scores = categoryScores(analysis);
  const presetId = findPresetId(weights);

  // Unmeasurable categories ('N/A') are left out: their weight goes to the others
  const effective = Object.fromEntries(
    CATEGORY_KEYS.map(key => [key, scores[key] === null ? 0 : weights[key]])
  ) as ScoreWeights;
  const shares = weightShares(effective);
  const measuredScores = Object.fromEntries(
    CATEGORY_KEYS.map(key => [key, scores[key] ?? 0])
  ) as Record<CategoryKey, number>;

  return {
    ...analysis,
    categories: analysis.categories.map(category => {
      const key = toCategoryKey(category.name);
      if (!key) return category;
      if (scores[key] === null) {
        const { weight: _ignored, ...unweighted } = category;
        return unweighted;
      }
      return { ...category, weight: round(shares[key]) };
    }),
    // The inactivity adjustment applies to the total whatever the weights
    score:
      analysis.notRated || totalWeight(effective) === 0
        ? 'N/A'
        : (weightedTotal(measuredScores, effective) * (analysis.inactivityFactor ?? 1)).toFixed(2),
    weighting: {
      isDefault: presetId === 'balanced',
      label: presetId === 'custom' ? CUSTOM_LABEL : WEIGHT_PRESETS[presetId].label,
    },
  };
}

/** The preset matching these weights, or 'custom' */
export function findPresetId(weights: ScoreWeights): 'custom' | PresetId {
  const match = (Object.keys(WEIGHT_PRESETS) as PresetId[]).find(id =>
    CATEGORY_KEYS.every(key => WEIGHT_PRESETS[id].weights[key] === weights[key])
  );
  return match ?? 'custom';
}

/**
 * Validate weights coming from storage or user input.
 * Values are rounded and clamped; invalid ones fall back to the default,
 * and all-zero weights (which would make the score meaningless) reset to the default.
 */
export function normalizeWeights(input: unknown): ScoreWeights {
  if (typeof input !== 'object' || input === null) return { ...DEFAULT_WEIGHTS };
  const source = input as Record<string, unknown>;

  const weights = Object.fromEntries(
    CATEGORY_KEYS.map(key => {
      const value = source[key];
      const valid = typeof value === 'number' && Number.isFinite(value);
      return [
        key,
        valid
          ? Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, Math.round(value)))
          : DEFAULT_WEIGHTS[key],
      ];
    })
  ) as ScoreWeights;

  return totalWeight(weights) === 0 ? { ...DEFAULT_WEIGHTS } : weights;
}

/** Total score (0..100) from category scores (0..CATEGORY_MAX each) */
export function weightedTotal(scores: Record<CategoryKey, number>, weights: ScoreWeights): number {
  const total = totalWeight(weights);
  if (total === 0) return 0;

  const weightedSum = CATEGORY_KEYS.reduce(
    (sum, key) => sum + (weights[key] * clampScore(scores[key])) / CATEGORY_MAX,
    0
  );
  return (weightedSum / total) * 100;
}

/** Share of the total (in percent) each category accounts for */
export function weightShares(weights: ScoreWeights): Record<CategoryKey, number> {
  const total = totalWeight(weights);
  return Object.fromEntries(
    CATEGORY_KEYS.map(key => [key, total === 0 ? 0 : (weights[key] / total) * 100])
  ) as Record<CategoryKey, number>;
}

/**
 * Category scores by key: null for unmeasurable categories ('N/A');
 * categories missing from the analysis count as 0
 */
function categoryScores(analysis: AnalysisResult): Record<CategoryKey, null | number> {
  const scores = Object.fromEntries(CATEGORY_KEYS.map(key => [key, 0])) as Record<
    CategoryKey,
    null | number
  >;
  for (const category of analysis.categories) {
    const key = toCategoryKey(category.name);
    if (!key) continue;
    const value = parseFloat(category.score);
    scores[key] = Number.isFinite(value) ? value : null;
  }
  return scores;
}

function clampScore(score: number): number {
  return Number.isFinite(score) ? Math.min(CATEGORY_MAX, Math.max(0, score)) : 0;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function toCategoryKey(name: string): CategoryKey | null {
  const key = name.toLowerCase();
  return (CATEGORY_KEYS as readonly string[]).includes(key) ? (key as CategoryKey) : null;
}

function totalWeight(weights: ScoreWeights): number {
  return CATEGORY_KEYS.reduce((sum, key) => sum + weights[key], 0);
}
