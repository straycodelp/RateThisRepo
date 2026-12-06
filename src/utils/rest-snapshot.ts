import {
  type ContributorData,
  type IssueData,
  type LanguageData,
  type PullRequestData,
  type ReleaseData,
  type RepositoryData,
} from '@/interfaces/repository.interface';
import { type CommunityFiles, type RepositorySnapshot } from '@/interfaces/snapshot.interface';

import {
  calculateIssueResolutionRate,
  calculatePrMergeRate,
  excludePullRequests,
  formatPercentage,
} from './repository-metrics';

/** Repository-wide totals obtained without a token through the Search API */
export interface ExactIssueCounts {
  closedIssues: number;
  /** Closed pull requests, merged ones included */
  closedPRs: number;
  mergedPRs: number;
  openIssues: number;
  openPRs: number;
}

/** Raw responses of the REST endpoints used without a token */
export interface RestRawData {
  /** Contributor documentation (null: unknown) */
  community: CommunityFiles | null;
  /** null when GitHub refuses to list them */
  contributors: ContributorData[] | null;
  /** Exact repository-wide totals from the Search API, when available */
  exactCounts?: ExactIssueCounts;
  issues: IssueData[];
  languages: LanguageData;
  /** Latest commit on the default branch (null when unknown or empty) */
  latestCommitDate?: null | string;
  pullRequests: PullRequestData[];
  readme: null | { deprecated: boolean; size: number; words: number };
  /** Commits in the recent window, counted exactly through the Link header */
  recentCommitCount: number;
  releases: ReleaseData[];
  repoData: RepositoryData;
}

type IssueFigures = Pick<RepositorySnapshot, 'issues' | 'pullRequests'>;

/**
 * Build a snapshot from REST data.
 * With exact counts (Search API, Link header) figures match the GraphQL path;
 * otherwise they are estimates on the latest 100 items (`exact: false`).
 */
export function snapshotFromRest(raw: RestRawData): RepositorySnapshot {
  const { exactCounts, repoData } = raw;

  return {
    contributors: raw.contributors,
    ...(exactCounts ? exactIssueFigures(exactCounts) : sampledIssueFigures(raw)),
    community: raw.community,
    languages: raw.languages,
    readme: raw.readme,
    recentCommits: raw.recentCommitCount,
    releases: {
      publishedDates: raw.releases
        .map(r => r.published_at)
        .filter((date): date is string => typeof date === 'string'),
      total: raw.releases.length,
    },
    repo: {
      archived: Boolean(repoData.archived),
      createdAt: repoData.created_at,
      defaultBranch: repoData.default_branch,
      description: repoData.description,
      fork: Boolean(repoData.fork),
      forks: repoData.forks_count,
      // Homepage only: GraphQL cannot tell whether Pages is enabled, and both paths must agree
      hasIssues: repoData.has_issues !== false,
      hasWebsite: (repoData.homepage ?? '').length > 0,
      hasWiki: Boolean(repoData.has_wiki),
      homepage: repoData.homepage,
      lastCommitAt: raw.latestCommitDate ?? null,
      licenseName: repoData.license?.name ?? null,
      parent: repoData.parent
        ? {
            defaultBranch: repoData.parent.default_branch,
            fullName: repoData.parent.full_name,
            homepage: repoData.parent.homepage ?? null,
          }
        : undefined,
      // pushed_at reflects code changes; updated_at also changes on stars/metadata edits
      pushedAt: repoData.pushed_at || repoData.updated_at,
      stars: repoData.stargazers_count,
      // watchers_count is the star count for historical reasons: never use it as watchers
      watchers: repoData.subscribers_count ?? 0,
    },
    source: 'rest',
  };
}

function exactIssueFigures(counts: ExactIssueCounts): IssueFigures {
  return {
    issues: {
      closed: counts.closedIssues,
      exact: true,
      open: counts.openIssues,
      resolutionRate: formatPercentage(
        counts.closedIssues,
        counts.openIssues + counts.closedIssues
      ),
    },
    pullRequests: {
      closed: counts.closedPRs,
      exact: true,
      mergeRate: formatPercentage(counts.mergedPRs, counts.closedPRs),
      open: counts.openPRs,
    },
  };
}

function sampledIssueFigures(raw: RestRawData): IssueFigures {
  const realIssues = excludePullRequests(raw.issues);
  const openPRs = raw.pullRequests.filter(pr => pr.state === 'open').length;
  return {
    issues: {
      closed: realIssues.filter(i => i.state === 'closed').length,
      exact: false,
      // open_issues_count includes open PRs: subtract the ones we know about
      open: Math.max(0, raw.repoData.open_issues_count - openPRs),
      resolutionRate: calculateIssueResolutionRate(realIssues),
    },
    pullRequests: {
      closed: raw.pullRequests.filter(pr => pr.state === 'closed').length,
      exact: false,
      mergeRate: calculatePrMergeRate(raw.pullRequests),
      open: openPRs,
    },
  };
}
