import { type ContributorData, type LanguageData } from './repository.interface';

/** Secondary data that may be missing; values double as user-facing labels */
export type MissingData =
  | 'contributors'
  | 'issues'
  | 'languages'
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
  /** null when GitHub refuses to list them (repository history too large) */
  contributors: ContributorData[] | null;
  issues: SnapshotIssues;
  languages: LanguageData;
  /** Secondary data GitHub did not return (e.g. lists refused on huge repositories) */
  missingData?: MissingData[];
  pullRequests: SnapshotPullRequests;
  readme: null | { size: number };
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
  description: null | string;
  fork: boolean;
  forks: number;
  hasWebsite: boolean;
  hasWiki: boolean;
  licenseName: null | string;
  /** Last push to the repository (code changes, not metadata updates) */
  pushedAt: string;
  stars: number;
  watchers: number;
}

export type SnapshotSource = 'graphql' | 'rest';
