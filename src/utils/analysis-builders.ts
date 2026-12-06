import { type InsightInputs } from '@/analysis/insights';
import {
  type ScoreCategory,
  type ScoreDetails,
  type ScoreInputs,
  type ScorePart,
} from '@/interfaces/analysis.interface';
import { type LanguageData } from '@/interfaces/repository.interface';
import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';

import { BusFactorCalculator } from './bus-factor';
import { isDocumentationSite } from './readme-text';
import {
  calculateAvgIssuesPerMonth,
  calculateAvgReleaseIntervalFromDates,
  daysBetween,
} from './repository-metrics';
import { sampleAdjusted } from './score-calculator';

/**
 * Pure functions that turn a repository snapshot into the values used by
 * scoring, insights and display. Kept separate from RepositoryAnalyzer,
 * which only orchestrates fetching and assembling the result.
 */

/** Metrics derived from a snapshot, shared by scoring, insights and display */
export interface DerivedMetrics {
  avgIssuesPerMonth: string;
  avgReleaseFrequency: string;
  busFactor: number;
  contributorsCount: number;
  creationDate: Date;
  daysSinceCreation: number;
  daysSinceLastPush: number;
  hasLicense: boolean;
  hasReadme: boolean;
  languageDistribution: Record<string, string>;
  lastPushDate: Date;
  readmeLength: number;
  totalIssues: number;
}

/**
 * GitHub refuses to list contributors only for repositories whose history is
 * too large: treat them as a very large community (the score caps anyway)
 */
export const UNLISTABLE_CONTRIBUTORS = { busFactor: 4, count: 100 };

/**
 * Issue and merge rates adjusted for sample size, as the Maintenance score uses
 * them, so insights and indicators agree with the score
 */
export function adjustedRates(s: RepositorySnapshot): { issues: string; pullRequests: string } {
  const adjust = (rate: string, count: number): string => {
    const value = sampleAdjusted(parseFloat(rate), count);
    return value === null || !Number.isFinite(value) ? 'N/A' : value.toFixed(2);
  };
  return {
    issues: adjust(s.issues.resolutionRate, s.issues.open + s.issues.closed),
    pullRequests: adjust(s.pullRequests.mergeRate, s.pullRequests.closed),
  };
}

export function buildActivityMessage(
  daysSinceLastPush: number,
  recentCommits: number,
  commitsUnavailable = false
): string {
  const base = `Last updated ${daysSinceLastPush} days ago`;
  // Unknown is not "no activity"
  if (commitsUnavailable) return `${base} (recent commit count unavailable)`;
  if (recentCommits > 0) return `${base}, ${recentCommits} recent commits`;
  if (daysSinceLastPush < 30) return `${base}, but no recent commits`;
  return `${base}, no recent activity`;
}

export function buildInsightInputs(s: RepositorySnapshot, m: DerivedMetrics): InsightInputs {
  return {
    avgReleaseFrequency: m.avgReleaseFrequency,
    busFactor: m.busFactor,
    closedPRs: s.pullRequests.closed,
    contributorsCount: m.contributorsCount,
    contributorsUnavailable: contributorsUnknown(s),
    daysSinceCreation: m.daysSinceCreation,
    daysSinceLastUpdate: m.daysSinceLastPush,
    description: s.repo.description,
    forks: s.repo.forks,
    hasLicense: m.hasLicense,
    hasReadme: m.hasReadme,
    hasWebsite: hasDocumentationSite(s),
    hasWiki: s.repo.hasWiki,
    issueResolutionRate: adjustedRates(s).issues,
    openIssues: s.issues.open,
    openPRs: s.pullRequests.open,
    prMergeRate: adjustedRates(s).pullRequests,
    readmeLength: m.readmeLength,
    readmeUnavailable: s.missingData?.includes('README') ?? false,
    readmeWords: s.readme?.words ?? null,
    recentCommits: s.recentCommits,
    releaseCount: s.releases.total,
    releasesUnavailable: s.missingData?.includes('releases') ?? false,
    stars: s.repo.stars,
    totalIssues: m.totalIssues,
  };
}

export function buildLanguageDistribution(languages: LanguageData): Record<string, string> {
  const totalBytes = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (totalBytes === 0) return {};
  return Object.fromEntries(
    Object.entries(languages).map(([lang, bytes]) => [
      lang,
      `${((bytes / totalBytes) * 100).toFixed(2)}%`,
    ])
  );
}

export function buildScoreCategories(
  details: ScoreDetails,
  parts?: Record<keyof ScoreDetails, ScorePart[]>
): ScoreCategory[] {
  const category = (
    key: keyof ScoreDetails,
    name: string,
    description: string,
    unmeasurable?: string
  ): ScoreCategory => {
    const score = details[key];
    return score === null
      ? { description: unmeasurable ?? description, name, score: 'N/A' }
      : { description, name, score: score.toFixed(2), ...(parts ? { parts: parts[key] } : {}) };
  };
  return [
    category('popularity', 'Popularity', 'Based on star count and community adoption'),
    category('activity', 'Activity', 'Based on recency of commits and development pace'),
    category(
      'community',
      'Community',
      'Based on contributor count, forks, and bus factor',
      'Not measurable: GitHub did not return the contributors list'
    ),
    category(
      'maintenance',
      'Maintenance',
      'Based on issue resolution, PR handling, and licensing',
      'Not measurable: GitHub returned no issue or pull request data for this repository'
    ),
    category(
      'documentation',
      'Documentation',
      'Based on the README, a documentation site, the description and contributor files'
    ),
  ];
}

export function buildScoreInputs(s: RepositorySnapshot, m: DerivedMetrics): ScoreInputs {
  return {
    archived: s.repo.archived,
    busFactor: m.busFactor,
    contributorFiles: s.community ?? null,
    contributorsCount: m.contributorsCount,
    contributorsUnavailable: contributorsUnknown(s),
    daysSinceLastUpdate: m.daysSinceLastPush,
    description: s.repo.description,
    forks: s.repo.forks,
    hasDocumentationSite: hasDocumentationSite(s),
    hasReadme: m.hasReadme,
    hasWebsite: s.repo.hasWebsite,
    hasWiki: s.repo.hasWiki,
    issueResolutionRate: s.issues.resolutionRate,
    issuesCount: s.issues.open + s.issues.closed,
    license: m.hasLicense,
    prMergeRate: s.pullRequests.mergeRate,
    prsClosedCount: s.pullRequests.closed,
    readmeLength: m.readmeLength,
    readmeUnavailable: s.missingData?.includes('README') ?? false,
    readmeWords: s.readme?.words,
    recentCommits: s.recentCommits,
    recentCommitsUnavailable: s.missingData?.includes('recent commits') ?? false,
    stars: s.repo.stars,
  };
}

/** A homepage that is not a page on GitHub (older snapshots: any homepage) */
export function hasDocumentationSite(s: RepositorySnapshot): boolean {
  return s.repo.homepage === undefined ? s.repo.hasWebsite : isDocumentationSite(s.repo.homepage);
}

/** GitHub App and bot accounts (dependabot[bot], renovate[bot], ...) */
export function isBot(login: string): boolean {
  return login.endsWith('[bot]');
}

/** Share (%) above which the measured maintenance rates count as good */
const WELL_MAINTAINED_MIN_RATE = 50;

/**
 * Same inputs as the Maintenance category: the average of the rates that
 * could be measured (issues closed, pull requests merged)
 */
export function isWellMaintained(resolutionRate: string, mergeRate: string): boolean {
  const rates = [resolutionRate, mergeRate].map(parseFloat).filter(Number.isFinite);
  if (rates.length === 0) return false;
  return rates.reduce((sum, rate) => sum + rate, 0) / rates.length > WELL_MAINTAINED_MIN_RATE;
}

/** Below this share of merged pull requests, a project takes contributions outside GitHub */
const OUTSIDE_GITHUB_MAX_MERGE_RATE = 5;
/** Enough closed pull requests to tell such a workflow from a few rejected ones */
const OUTSIDE_GITHUB_MIN_CLOSED_PRS = 50;

/** Contributors GitHub did not return, or a fork's own contributors that cannot be told apart */
export function contributorsUnknown(s: RepositorySnapshot): boolean {
  return (s.missingData?.includes('contributors') ?? false) || s.forkContributors === 'unknown';
}

/** Derive the metrics that are not directly part of the snapshot */
export function deriveMetrics(s: RepositorySnapshot, now: Date): DerivedMetrics {
  const creationDate = new Date(s.repo.createdAt);
  // The default branch's latest commit: pushedAt also moves on bot/CI pushes to other branches
  const lastPushDate = new Date(s.repo.lastCommitAt ?? s.repo.pushedAt);
  const daysSinceCreation = daysBetween(creationDate, now);
  const totalIssues = s.issues.open + s.issues.closed;
  const people = s.contributors?.filter(c => !isBot(c.login)) ?? null;

  return {
    avgIssuesPerMonth: calculateAvgIssuesPerMonth(totalIssues, daysSinceCreation),
    avgReleaseFrequency: calculateAvgReleaseIntervalFromDates(s.releases.publishedDates, now),
    busFactor:
      people === null ? UNLISTABLE_CONTRIBUTORS.busFactor : BusFactorCalculator.calculate(people),
    contributorsCount: people === null ? UNLISTABLE_CONTRIBUTORS.count : people.length,
    creationDate,
    daysSinceCreation,
    daysSinceLastPush: daysBetween(lastPushDate, now),
    hasLicense: s.repo.licenseName !== null,
    hasReadme: s.readme !== null,
    languageDistribution: buildLanguageDistribution(s.languages),
    lastPushDate,
    readmeLength: s.readme?.size ?? 0,
    totalIssues,
  };
}

export function formatRate(rate: string): string {
  return rate !== 'N/A' ? `${rate}%` : 'N/A';
}

/**
 * Projects that close pull requests without merging them take code contributions
 * elsewhere (gcc-mirror/gcc: 0 of 76 with issues disabled; golang/go: 1 of 5014,
 * reviewed on Gerrit): their merge rate says nothing about maintenance, so it
 * becomes unknown. A large sample is required, so that a fork or a small
 * project with a few rejected pull requests is not mistaken for one.
 */
export function withExternalContributionWorkflow(s: RepositorySnapshot): RepositorySnapshot {
  const mergeRate = parseFloat(s.pullRequests.mergeRate);
  const outside =
    Number.isFinite(mergeRate) &&
    mergeRate < OUTSIDE_GITHUB_MAX_MERGE_RATE &&
    s.pullRequests.closed >= OUTSIDE_GITHUB_MIN_CLOSED_PRS;
  if (!outside) return s;

  return {
    ...s,
    contributionsOutsideGitHub: true,
    pullRequests: { ...s.pullRequests, mergeRate: 'N/A' },
  };
}
