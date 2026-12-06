import { type CommunityFiles, type ForkInfo } from './snapshot.interface';
import { type SnapshotSource } from './snapshot.interface';

export interface AnalysisResult {
  activityMessage: string;
  /** ISO date of the analysis; set when the result is served from the cache */
  analyzedAt?: string;
  categories: ScoreCategory[];
  /** Contributor documentation; null or absent when unknown */
  contributorFiles?: CommunityFiles | null;
  /** True when some secondary data could not be retrieved (the result is cached briefly) */
  dataIncomplete?: boolean;
  description: null | string;
  /** Forks only: the original repository and how far this one has diverged */
  fork?: ForkInfo;
  hasCommunity: boolean;
  hasReadme: boolean;
  hasWebsite: boolean;
  hasWiki: boolean;
  /**
   * Factor (0.5-1) applied to the total score for long inactivity or archiving.
   * Optional: analyses stored by older versions do not include it.
   */
  inactivityFactor?: number;
  isActive: boolean;
  /** Optional: analyses stored by older versions do not include it */
  isArchived?: boolean;
  /** Optional: analyses stored by older versions do not include it */
  isFork?: boolean;
  isPopular: boolean;
  isWellDocumented: boolean;
  isWellMaintained: boolean;
  metrics: RepositoryMetrics;
  /**
   * True when issue and pull request figures are repository-wide totals,
   * false when estimated from recent items. Optional for older analyses.
   */
  metricsExact?: boolean;
  /**
   * Where the metrics come from: 'graphql' (token, exact totals) or 'rest'
   * (no token, issue/PR figures estimated from recent items).
   * Optional: analyses stored by older versions do not include it.
   */
  metricsSource?: SnapshotSource;
  /** Why the repository gets no score (e.g. a copy without changes of its own) */
  notRated?: string;
  readmeLength: number;
  /** Words of prose in the README (optional: absent from older analyses) */
  readmeWords?: number;
  recommendations: string[];
  repoName: string;
  score: string;
  /**
   * Raw inputs used to compute the score, so it can be recomputed
   * (e.g. with custom weights) without new API calls.
   * Optional: analyses stored by older versions do not include it.
   */
  scoreInputs?: ScoreInputs;
  strengths: string[];
  /** Set when the displayed score was computed with the user's category weights */
  weighting?: ScoreWeighting;
}

export interface RepositoryMetrics {
  avgIssuesPerMonth: string;
  avgReleaseFrequency: string;
  busFactor: number;
  closedIssues: number;
  closedPRs: number;
  contributors: number;
  creationDate: string;
  daysSinceLastUpdate: number;
  forks: number;
  issueResolutionRate: string;
  languages: Record<string, string>;
  lastUpdate: string;
  license: string;
  openIssues: number;
  openPRs: number;
  prMergeRate: string;
  recentCommits: number;
  releaseCount: number;
  repoAge: string;
  stars: number;
  watchers: number;
}

export interface ScoreCategory {
  description: string;
  name: string;
  /** What the score is made of (optional: absent from older cached results) */
  parts?: ScorePart[];
  score: string;
  /** Share of the total score (percent) under the current weights */
  weight?: number;
}

export interface ScoreDetails {
  activity: number;
  /** null when not measurable (GitHub did not return the contributors list) */
  community: null | number;
  documentation: number;
  /** null when not measurable (no issue or pull request data) */
  maintenance: null | number;
  popularity: number;
}

/** Raw metrics the score is computed from */
export interface ScoreInputs {
  /** Archived (read-only) repositories get the full inactivity adjustment */
  archived?: boolean;
  busFactor: number;
  /** Contributor documentation; null or absent when unknown */
  contributorFiles?: CommunityFiles | null;
  contributorsCount: number;
  /** True when GitHub did not return the contributors list (unknown, not zero) */
  contributorsUnavailable?: boolean;
  /** Days since the latest commit on the default branch (last push when unknown) */
  daysSinceLastUpdate: number;
  description: null | string;
  forks: number;
  /** Homepage that is not a page on GitHub (optional: older inputs use hasWebsite) */
  hasDocumentationSite?: boolean;
  hasReadme: boolean;
  hasWebsite: boolean;
  hasWiki: boolean;
  issueResolutionRate: string;
  /**
   * Issues the resolution rate is based on (open + closed). Optional: inputs
   * stored by older versions do not include it, and their rate is used as is
   */
  issuesCount?: number;
  license: boolean;
  prMergeRate: string;
  /** Closed pull requests the merge rate is based on (optional, as issuesCount) */
  prsClosedCount?: number;
  readmeLength: number;
  /** True when the README request failed (unknown, not absent) */
  readmeUnavailable?: boolean;
  /** Words of prose in the README (optional: older inputs only have its size) */
  readmeWords?: number;
  recentCommits: number;
  /** True when GitHub did not return the commit list (unknown, not zero) */
  recentCommitsUnavailable?: boolean;
  stars: number;
}

/** One component of a category score, before scaling to 20 */
export interface ScorePart {
  /** What was measured, with its value ("Stars (1,234)") */
  label: string;
  max: number;
  points: number;
}

/** Describes the category weights a score was computed with */
export interface ScoreWeighting {
  /** True for the default (equal) weights */
  isDefault: boolean;
  /** Preset name, or "Custom weights" */
  label: string;
}
