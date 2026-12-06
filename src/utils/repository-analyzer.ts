import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { type ContributorData } from '@/interfaces/repository.interface';
import {
  type ForkParent,
  type MissingData,
  type RepositorySnapshot,
} from '@/interfaces/snapshot.interface';

import { analyzeSnapshot } from './analyze-snapshot';
import { ownContributors } from './fork-contributors';
import { fetchForkDetails, type ForkDetails } from './fork-graphql';
import { GitHubAPI, GitHubApiError } from './github-api';
import {
  fetchGraphqlRepository,
  GraphqlResponseError,
  snapshotFromGraphql,
} from './graphql-snapshot';
import { RECENT_COMMITS_WINDOW_DAYS } from './repository-metrics';
import { type ExactIssueCounts, snapshotFromRest } from './rest-snapshot';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Analyzes a GitHub repository and generates a quality score and insights.
 *
 * With a token, data comes from the GraphQL API (exact totals, 3 requests);
 * without one, from the REST API (estimates on recent items, 8 requests).
 */
export class RepositoryAnalyzer {
  private api: GitHubAPI;
  private fetchFn: typeof fetch;
  private repoName: string;
  private token: null | string;
  private username: string;

  constructor(
    username: string,
    repoName: string,
    token: null | string = null,
    fetchFn: typeof fetch = (...args) => fetch(...args)
  ) {
    this.username = username;
    this.repoName = repoName;
    this.token = token;
    this.fetchFn = fetchFn;
    this.api = new GitHubAPI(username, repoName, token);
  }

  /**
   * Analyze the repository and generate a comprehensive report
   * @param now Reference date for time-based metrics (injectable for tests)
   * @returns Promise with the analysis result
   */
  public async analyze(now: Date = new Date()): Promise<AnalysisResult> {
    try {
      const snapshot = await this.fetchSnapshot(now);
      debugLog('analysis', `Repository snapshot fetched (${snapshot.source}):`, snapshot);
      return analyzeSnapshot(snapshot, `${this.username}/${this.repoName}`, now);
    } catch (error) {
      errorLog('analysis', 'Error analyzing repository:', error);
      throw error;
    }
  }

  /**
   * GraphQL with a token; REST without one, or when GraphQL returns
   * unexpected data or a server error. Authentication, rate-limit and
   * not-found errors are surfaced, since REST would fail the same way.
   */
  public async fetchSnapshot(now: Date): Promise<RepositorySnapshot> {
    return this.withForkComparison(await this.fetchRepositorySnapshot(now));
  }

  /**
   * Exact repository-wide counts through the Search API (no token needed).
   * Searches do not follow renames, so the canonical name is used.
   * @returns null when any search fails (e.g. search rate limit: 10/minute)
   */
  private async fetchExactCounts(fullName: string): Promise<ExactIssueCounts | null> {
    const count = (qualifiers: string) => this.api.searchIssueCount(fullName, qualifiers);
    try {
      const [openIssues, closedIssues, openPRs, closedPRs, mergedPRs] = await Promise.all([
        count('is:issue is:open'),
        count('is:issue is:closed'),
        count('is:pr is:open'),
        count('is:pr is:closed'),
        count('is:pr is:merged'),
      ]);
      return { closedIssues, closedPRs, mergedPRs, openIssues, openPRs };
    } catch (error) {
      debugLog('analysis', 'Exact counts unavailable, using recent items instead:', error);
      return null;
    }
  }

  /** The fork's divergence and contributor files through GraphQL; null to compare through REST */
  private async fetchForkDetails(
    branch: string,
    parent: ForkParent,
    token: string
  ): Promise<ForkDetails | null> {
    try {
      return await fetchForkDetails(
        { branch, name: this.repoName, owner: this.username, parent },
        token,
        this.fetchFn
      );
    } catch (error) {
      const recoverable =
        error instanceof GraphqlResponseError ||
        (error instanceof GitHubApiError && error.status >= 500);
      if (!recoverable) throw error;
      debugLog('analysis', 'Fork details unavailable through GraphQL, using REST:', error);
      return null;
    }
  }

  private async fetchGraphqlSnapshot(token: string, now: Date): Promise<RepositorySnapshot> {
    const since = recentWindowStart(now);
    const missing: MissingData[] = [];
    const [repository, contributors, readme, community] = await Promise.all([
      fetchGraphqlRepository(this.username, this.repoName, token, since, this.fetchFn),
      optional(this.api.getContributors(), [], 'contributors', missing),
      optional(this.api.getReadme(), null, 'README', missing),
      optional(this.api.getCommunityFiles(), null, 'community profile', missing),
    ]);

    return {
      ...snapshotFromGraphql(repository, {
        community,
        contributors,
        readme,
      }),
      missingData: missing,
    };
  }

  /** Contributors to the fork's own commits; null when the original's list is unavailable */
  private async fetchOwnContributors(
    fork: ContributorData[],
    parentFullName: string,
    missing: MissingData[]
  ): Promise<ContributorData[] | null> {
    const [owner = '', name = ''] = parentFullName.split('/');
    const parentList = await optional(
      new GitHubAPI(owner, name, this.token).getContributors(),
      null,
      'contributors',
      missing
    );
    return parentList ? ownContributors(fork, parentList) : null;
  }

  private async fetchRepositorySnapshot(now: Date): Promise<RepositorySnapshot> {
    if (!this.token) return this.fetchRestSnapshot(now);

    try {
      return await this.fetchGraphqlSnapshot(this.token, now);
    } catch (error) {
      const recoverable =
        error instanceof GraphqlResponseError ||
        (error instanceof GitHubApiError && error.status >= 500);
      if (!recoverable) throw error;

      errorLog('analysis', 'GraphQL request failed, falling back to REST:', error);
      return this.fetchRestSnapshot(now);
    }
  }

  /**
   * Without a token: repository data plus exact counts (Search API and Link
   * headers), so figures match the GraphQL path. If searches are unavailable,
   * issue and pull request figures fall back to the latest 100 items.
   */
  private async fetchRestSnapshot(now: Date): Promise<RepositorySnapshot> {
    // Only the repository itself is essential: on very large repositories GitHub
    // may refuse some lists (404, 429 "heavy load"), which then count as missing
    const missing: MissingData[] = [];
    const [
      repoData,
      contributors,
      releases,
      languages,
      readme,
      recentCommitCount,
      latestCommitDate,
      community,
    ] = await Promise.all([
      this.api.getRepositoryData(),
      optional(this.api.getContributors(), [], 'contributors', missing),
      optional(this.api.getReleases(), [], 'releases', missing),
      optional(this.api.getLanguages(), {}, 'languages', missing),
      optional(this.api.getReadme(), null, 'README', missing),
      optional<null | number>(
        this.api.countCommitsSince(recentWindowStart(now)),
        null,
        'recent commits',
        missing
      ),
      optional(this.api.getLatestCommitDate(), null, 'last commit date', missing),
      optional(this.api.getCommunityFiles(), null, 'community profile', missing),
    ]);

    const fullName = repoData.full_name || `${this.username}/${this.repoName}`;
    const exactCounts = await this.fetchExactCounts(fullName);
    const [issues, pullRequests] = exactCounts
      ? [[], []]
      : await Promise.all([
          optional(this.api.getIssues(), [], 'issues', missing),
          optional(this.api.getPullRequests(), [], 'pull requests', missing),
        ]);

    const snapshot = snapshotFromRest({
      community,
      contributors,
      exactCounts: exactCounts ?? undefined,
      issues: issues ?? [],
      languages: languages ?? {},
      latestCommitDate,
      pullRequests: pullRequests ?? [],
      readme,
      recentCommitCount: recentCommitCount ?? 0,
      releases: releases ?? [],
      repoData,
    });
    return { ...snapshot, missingData: missing };
  }

  /**
   * Forks: compare with the original, so that a copy without changes of its own
   * is not scored with the original's history. With a token, one GraphQL request
   * also returns the fork's files for contributors. For a fork with commits of its
   * own, the original's contributors are fetched to tell its own contributors apart.
   * Unknown when a request fails.
   */
  private async withForkComparison(s: RepositorySnapshot): Promise<RepositorySnapshot> {
    const { defaultBranch, fork, parent } = s.repo;
    if (!fork || !parent || !defaultBranch) return s;

    const details = this.token
      ? await this.fetchForkDetails(defaultBranch, parent, this.token)
      : null;
    const missing: MissingData[] = [];
    const comparison =
      details ??
      (await optional(
        this.api.compareWith(parent.fullName, parent.defaultBranch, defaultBranch),
        null,
        'fork comparison',
        missing
      ));
    const hasOwnCommits = (comparison?.aheadBy ?? 0) > 0;
    const contributors =
      hasOwnCommits && s.contributors
        ? await this.fetchOwnContributors(s.contributors, parent.fullName, missing)
        : null;

    return {
      ...s,
      community: details?.community ?? s.community,
      forkOf: {
        aheadBy: comparison?.aheadBy ?? null,
        behindBy: comparison?.behindBy ?? null,
        contributors,
        parent: parent.fullName,
      },
      missingData: [...(s.missingData ?? []), ...missing],
    };
  }
}

/**
 * Await a secondary request; on failure record it as missing and use the fallback.
 * Rate-limit and authentication errors still fail the analysis: every other
 * request would fail the same way and the user needs to act on them.
 */
async function optional<T>(
  request: Promise<T>,
  fallback: T,
  name: MissingData,
  missing: MissingData[]
): Promise<T> {
  try {
    return await request;
  } catch (error) {
    const fatal = !(error instanceof GitHubApiError) || error.isRateLimit || error.status === 401;
    if (fatal) throw error;
    debugLog('analysis', `Could not retrieve ${name}:`, error);
    missing.push(name);
    return fallback;
  }
}

/** Start of the recent-activity window */
function recentWindowStart(now: Date): Date {
  return new Date(now.getTime() - RECENT_COMMITS_WINDOW_DAYS * MS_PER_DAY);
}
