import { RecommendationsAnalyzer, StrengthsAnalyzer } from '@/analysis/insights';
import { AnalysisResult, ScoreDetails } from '@/interfaces/analysis.interface';
import { MissingData, RepositorySnapshot } from '@/interfaces/snapshot.interface';

import {
  buildActivityMessage,
  buildInsightInputs,
  buildScoreCategories,
  buildScoreInputs,
  DerivedMetrics,
  deriveMetrics,
  formatRate,
} from './analysis-builders';
import { GitHubAPI, GitHubApiError } from './github-api';
import {
  fetchGraphqlRepository,
  GraphqlResponseError,
  snapshotFromGraphql,
} from './graphql-snapshot';
import { RECENT_COMMITS_WINDOW_DAYS } from './repository-metrics';
import { snapshotFromRest } from './rest-snapshot';
import { ScoreCalculator } from './score-calculator';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const UNLISTABLE_CONTRIBUTORS_NOTICE =
  'ℹ️ GitHub does not list contributors for repositories this large - community metrics assume a very large contributor base';

const ARCHIVED_NOTICE =
  '🗄️ This repository is archived - it is read-only and no longer actively maintained';
const FORK_NOTICE =
  'ℹ️ This repository is a fork - metrics describe the fork, not the upstream project';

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

      const metrics = deriveMetrics(snapshot, now);
      const scoreInputs = buildScoreInputs(snapshot, metrics);
      const score = new ScoreCalculator(scoreInputs).calculate();

      return { ...this.buildResult(snapshot, metrics, score), scoreInputs };
    } catch (error) {
      errorLog('analysis', 'Error analyzing repository:', error);
      throw error;
    }
  }

  private buildInsights(
    s: RepositorySnapshot,
    m: DerivedMetrics
  ): { recommendations: string[]; strengths: string[] } {
    const inputs = buildInsightInputs(s, m);
    const strengths = StrengthsAnalyzer.identify(inputs);
    const recommendations = RecommendationsAnalyzer.generate(inputs);

    const notices = [
      ...(s.repo.archived ? [ARCHIVED_NOTICE] : []),
      ...(s.repo.fork ? [FORK_NOTICE] : []),
      ...(s.contributors === null ? [UNLISTABLE_CONTRIBUTORS_NOTICE] : []),
      ...(s.missingData?.length ? [missingDataNotice(s.missingData)] : []),
    ];

    return { recommendations: [...notices, ...recommendations], strengths };
  }

  private buildResult(
    s: RepositorySnapshot,
    m: DerivedMetrics,
    score: { details: ScoreDetails; total: string }
  ): AnalysisResult {
    const { recommendations, strengths } = this.buildInsights(s, m);
    const resolutionRate = s.issues.resolutionRate;

    return {
      activityMessage: buildActivityMessage(m.daysSinceLastPush, s.recentCommits),
      categories: buildScoreCategories(score.details),
      description: s.repo.description,
      hasCommunity: m.contributorsCount > 3 && m.busFactor > 1,
      hasReadme: m.hasReadme,
      hasWebsite: s.repo.hasWebsite,
      hasWiki: s.repo.hasWiki,
      isActive: (m.daysSinceLastPush < 30 && s.recentCommits > 0) || s.recentCommits > 5,
      isArchived: s.repo.archived,
      isFork: s.repo.fork,
      isPopular: s.repo.stars > 100,
      isWellDocumented: (m.hasReadme && m.readmeLength > 300) || (s.repo.hasWebsite && m.hasReadme),
      isWellMaintained: resolutionRate !== 'N/A' && parseFloat(resolutionRate) > 50,
      metrics: {
        avgIssuesPerMonth: m.avgIssuesPerMonth,
        avgReleaseFrequency: m.avgReleaseFrequency,
        busFactor: m.busFactor,
        closedIssues: s.issues.closed,
        closedPRs: s.pullRequests.closed,
        contributors: m.contributorsCount,
        creationDate: m.creationDate.toLocaleDateString(),
        daysSinceLastUpdate: m.daysSinceLastPush,
        forks: s.repo.forks,
        issueResolutionRate: formatRate(resolutionRate),
        languages: m.languageDistribution,
        lastUpdate: `${m.lastPushDate.toLocaleDateString()} (${m.daysSinceLastPush} days ago)`,
        license: s.repo.licenseName ?? 'None',
        openIssues: s.issues.open,
        openPRs: s.pullRequests.open,
        prMergeRate: formatRate(s.pullRequests.mergeRate),
        recentCommits: s.recentCommits,
        releaseCount: s.releases.total,
        repoAge: `${m.daysSinceCreation} days`,
        stars: s.repo.stars,
        watchers: s.repo.watchers,
      },
      metricsSource: s.source,
      readmeLength: m.readmeLength,
      recommendations,
      repoName: `${this.username}/${this.repoName}`,
      score: score.total,
      strengths,
    };
  }

  private async fetchGraphqlSnapshot(token: string, now: Date): Promise<RepositorySnapshot> {
    const since = new Date(now.getTime() - RECENT_COMMITS_WINDOW_DAYS * MS_PER_DAY);
    const missing: MissingData[] = [];
    const [repository, contributors, readme] = await Promise.all([
      fetchGraphqlRepository(this.username, this.repoName, token, since, this.fetchFn),
      optional(this.api.getContributors(), [], 'contributors', missing),
      optional(this.api.getReadme(), null, 'README', missing),
    ]);

    return {
      ...snapshotFromGraphql(repository, {
        contributors,
        readme: readme ? { size: readme.size } : null,
      }),
      missingData: missing,
    };
  }

  private async fetchRestSnapshot(now: Date): Promise<RepositorySnapshot> {
    // Only the repository itself is essential: on very large repositories GitHub
    // may refuse some lists (404, 429 "heavy load"), which then count as missing
    const missing: MissingData[] = [];
    const [repoData, issues, pullRequests, contributors, commits, releases, languages, readme] =
      await Promise.all([
        this.api.getRepositoryData(),
        optional(this.api.getIssues(), [], 'issues', missing),
        optional(this.api.getPullRequests(), [], 'pull requests', missing),
        optional(this.api.getContributors(), [], 'contributors', missing),
        optional(this.api.getCommits(), [], 'recent commits', missing),
        optional(this.api.getReleases(), [], 'releases', missing),
        optional(this.api.getLanguages(), {}, 'languages', missing),
        optional(this.api.getReadme(), null, 'README', missing),
      ]);

    const snapshot = snapshotFromRest(
      {
        commits: commits ?? [],
        contributors,
        issues: issues ?? [],
        languages: languages ?? {},
        pullRequests: pullRequests ?? [],
        readme,
        releases: releases ?? [],
        repoData,
      },
      now
    );
    return { ...snapshot, missingData: missing };
  }

  /**
   * GraphQL with a token; REST without one, or when GraphQL returns
   * unexpected data or a server error. Authentication, rate-limit and
   * not-found errors are surfaced, since REST would fail the same way.
   */
  private async fetchSnapshot(now: Date): Promise<RepositorySnapshot> {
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
}

function missingDataNotice(missing: MissingData[]): string {
  return `ℹ️ Some data could not be retrieved from GitHub (${missing.join(', ')}) - related metrics may be underestimated`;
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
