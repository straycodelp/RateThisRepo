import {
  CommitData,
  ContributorData,
  IssueData,
  LanguageData,
  PullRequestData,
  ReadmeData,
  ReleaseData,
  RepositoryData,
} from '@/interfaces/repository.interface';
import { RepositorySnapshot } from '@/interfaces/snapshot.interface';

import {
  calculateIssueResolutionRate,
  calculatePrMergeRate,
  countRecentCommits,
  excludePullRequests,
} from './repository-metrics';

/** Raw responses of the REST endpoints used without a token */
export interface RestRawData {
  commits: CommitData[];
  /** null when GitHub refuses to list them */
  contributors: ContributorData[] | null;
  issues: IssueData[];
  languages: LanguageData;
  pullRequests: PullRequestData[];
  readme: null | ReadmeData;
  releases: ReleaseData[];
  repoData: RepositoryData;
}

/**
 * Build a snapshot from REST data.
 * List endpoints return at most 100 recent items, so issue and pull request
 * figures are estimates computed on that sample (`exact: false`).
 */
export function snapshotFromRest(raw: RestRawData, now: Date): RepositorySnapshot {
  const { repoData } = raw;

  const realIssues = excludePullRequests(raw.issues);
  const openPRs = raw.pullRequests.filter(pr => pr.state === 'open').length;

  return {
    contributors: raw.contributors,
    issues: {
      closed: realIssues.filter(i => i.state === 'closed').length,
      exact: false,
      // open_issues_count includes open PRs: subtract the ones we know about
      open: Math.max(0, repoData.open_issues_count - openPRs),
      resolutionRate: calculateIssueResolutionRate(realIssues),
    },
    languages: raw.languages,
    pullRequests: {
      closed: raw.pullRequests.filter(pr => pr.state === 'closed').length,
      exact: false,
      mergeRate: calculatePrMergeRate(raw.pullRequests),
      open: openPRs,
    },
    readme: raw.readme ? { size: raw.readme.size } : null,
    recentCommits: countRecentCommits(raw.commits, now),
    releases: {
      publishedDates: raw.releases
        .map(r => r.published_at)
        .filter((date): date is string => typeof date === 'string'),
      total: raw.releases.length,
    },
    repo: {
      archived: Boolean(repoData.archived),
      createdAt: repoData.created_at,
      description: repoData.description,
      fork: Boolean(repoData.fork),
      forks: repoData.forks_count,
      hasWebsite: Boolean(repoData.has_pages || (repoData.homepage ?? '').length > 0),
      hasWiki: Boolean(repoData.has_wiki),
      licenseName: repoData.license?.name ?? null,
      // pushed_at reflects code changes; updated_at also changes on stars/metadata edits
      pushedAt: repoData.pushed_at || repoData.updated_at,
      stars: repoData.stargazers_count,
      watchers: repoData.subscribers_count || repoData.watchers_count,
    },
    source: 'rest',
  };
}
