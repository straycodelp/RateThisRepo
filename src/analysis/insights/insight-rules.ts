/**
 * Shared inputs and rule helpers for the insight analyzers.
 *
 * Each insight is a declarative rule: a message shown when a condition holds.
 * Tiered insights (e.g. "very popular" / "popular") are groups where only the
 * first matching rule applies.
 */

/** A single rule, or a tier of rules where only the first match applies */
export type InsightEntry = InsightRule | InsightRule[];

/** Repository metrics the insight analyzers read */
export interface InsightInputs {
  /** Average days between releases, or 'N/A' */
  avgReleaseFrequency: string;
  busFactor: number;
  closedPRs: number;
  contributorsCount: number;
  /** True when GitHub did not return the contributors list (unknown, not zero) */
  contributorsUnavailable: boolean;
  daysSinceCreation: number;
  /** Days since the latest commit on the default branch */
  daysSinceLastUpdate: number;
  description: null | string;
  forks: number;
  hasLicense: boolean;
  hasReadme: boolean;
  hasWebsite: boolean;
  hasWiki: boolean;
  /** Percentage string ("72.50") or 'N/A' */
  issueResolutionRate: string;
  openIssues: number;
  openPRs: number;
  /** Percentage string ("72.50") or 'N/A' */
  prMergeRate: string;
  readmeLength: number;
  /** True when the README request failed (unknown, not absent) */
  readmeUnavailable: boolean;
  /** Words of prose in the README; null when only its size is known */
  readmeWords: null | number;
  recentCommits: number;
  releaseCount: number;
  /** True when the releases request failed (unknown, not zero) */
  releasesUnavailable: boolean;
  stars: number;
  totalIssues: number;
}

export interface InsightRule {
  message: string;
  when: (inputs: InsightInputs) => boolean;
}

/** Evaluate entries in order and return the matching messages */
export function evaluateRules(entries: InsightEntry[], inputs: InsightInputs): string[] {
  return entries.flatMap(entry => {
    const tier = Array.isArray(entry) ? entry : [entry];
    const match = tier.find(rule => rule.when(inputs));
    return match ? [match.message] : [];
  });
}

/** Parse a percentage string; null for 'N/A' or invalid values */
export function rate(value: string): null | number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** True when the rate is known and greater than the threshold */
export const rateAbove = (value: string, threshold: number): boolean =>
  (rate(value) ?? -Infinity) > threshold;

/** True when the rate is known and lower than the threshold */
export const rateBelow = (value: string, threshold: number): boolean =>
  (rate(value) ?? Infinity) < threshold;
