import { type ContributorData, type LanguageData } from './repository.interface';

/** Contributor documentation files reported by GitHub's community profile */
export interface CommunityFiles {
  codeOfConduct: boolean;
  contributing: boolean;
  issueTemplate: boolean;
  pullRequestTemplate: boolean;
}

export interface ForkInfo {
  /** Commits on the fork's default branch that the original does not have; null when unknown */
  aheadBy: null | number;
  /** Commits of the original that the fork does not have; null when unknown */
  behindBy: null | number;
  /**
   * Contributors to the fork's own commits (see ownContributors); null when unknown
   * or when the fork has no commits of its own, undefined in older snapshots
   */
  contributors?: ContributorData[] | null;
  /** "owner/repo" of the original repository */
  parent: string;
}

/** Where a fork comes from, as both APIs report it (needed to compare branches) */
export interface ForkParent {
  defaultBranch: string;
  fullName: string;
  /** The original's homepage (optional: absent from older snapshots) */
  homepage?: null | string;
}

/** Secondary data that may be missing; values double as user-facing labels */
export type MissingData =
  | 'community profile'
  | 'contributors'
  | 'fork comparison'
  | 'issues'
  | 'languages'
  | 'last commit date'
  | 'pull requests'
  | 'README'
  | 'recent commits'
  | 'releases';

/**
 * Source-independent view of a repository, produced either from the REST API
 * (no token: sampled figures) or from the GraphQL API (token: exact totals).
 * Metrics, scoring and insights are computed only from this shape.
 */
export interface RepositorySnapshot {
  community?: CommunityFiles | null; /**
   * Contributor documentation; null when GitHub does not report it (forks) or the
   * request failed, undefined in older snapshots
   */
  /**
   * True when the project takes code contributions outside GitHub
   * (pull requests closed without merging)
   */
  contributionsOutsideGitHub?: boolean;

  /** null when GitHub refuses to list them (repository history too large) */
  contributors: ContributorData[] | null;
  /**
   * Set when scoring a fork with commits of its own (not recorded): its community is
   * measured on the contributors to its own commits, or unknown when they cannot be
   * told apart from the original's
   */
  forkContributors?: 'own' | 'unknown';
  /** Forks only: the original repository and how far this one has diverged */
  forkOf?: ForkInfo;
  issues: SnapshotIssues;
  languages: LanguageData;
  /** Secondary data GitHub did not return (e.g. lists refused on huge repositories) */
  missingData?: MissingData[];
  pullRequests: SnapshotPullRequests;
  /**
   * Words of prose; deprecated: the README opens by declaring the project deprecated
   * (both optional: absent from older snapshots)
   */
  readme: null | { deprecated?: boolean; size: number; words?: number };
  /** Commits on the default branch in the recent-activity window */
  recentCommits: number;
  releases: SnapshotReleases;
  repo: SnapshotRepository;
  source: SnapshotSource;
}

export interface SnapshotIssues {
  /** Closed issues: repository total when exact, otherwise within the sample */
  closed: number;
  /** True when counts are repository-wide totals rather than a recent sample */
  exact: boolean;
  /** Open issues in the repository (pull requests excluded) */
  open: number;
  /** Percentage of closed issues ("72.50"), or 'N/A' without issues */
  resolutionRate: string;
}

export interface SnapshotPullRequests {
  /** Closed pull requests, merged ones included */
  closed: number;
  exact: boolean;
  /** Percentage of closed pull requests that were merged, or 'N/A' */
  mergeRate: string;
  open: number;
}

export interface SnapshotReleases {
  /** Publication dates (ISO) of published releases, drafts excluded */
  publishedDates: string[];
  /** Number of releases */
  total: number;
}

export interface SnapshotRepository {
  archived: boolean;
  createdAt: string;
  /** Name of the default branch (optional: absent from older snapshots) */
  defaultBranch?: string;
  description: null | string;
  fork: boolean;
  forks: number;
  /** False when GitHub issues are disabled (e.g. mirrors tracking issues elsewhere) */
  hasIssues: boolean;
  hasWebsite: boolean;
  hasWiki: boolean;
  /** Project homepage as set on GitHub (optional: absent from older snapshots) */
  homepage?: null | string;
  /**
   * Latest commit on the default branch. Activity is measured from it: pushedAt
   * also changes on pushes to any other branch (bots, CI)
   */
  lastCommitAt: null | string;
  licenseName: null | string;
  /** Forks only: the original repository */
  parent?: ForkParent;
  /** Last push to the repository (code changes, not metadata updates) */
  pushedAt: string;
  stars: number;
  watchers: number;
}

export type SnapshotSource = 'graphql' | 'rest';
