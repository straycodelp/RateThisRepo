import { RecommendationsAnalyzer, StrengthsAnalyzer } from '@/analysis/insights';
import {
  AnalysisResult,
  ScoreCategory,
  ScoreDetails,
  ScoreInputs,
} from '@/interfaces/analysis.interface';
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

import { BusFactorCalculator } from './bus-factor';
import { GitHubAPI } from './github-api';
import {
  calculateAvgIssuesPerMonth,
  calculateAvgReleaseInterval,
  calculateIssueResolutionRate,
  calculatePrMergeRate,
  countRecentCommits,
  daysBetween,
  excludePullRequests,
} from './repository-metrics';
import { ScoreCalculator } from './score-calculator';

/** Metrics derived from raw data, shared by scoring, insights and display */
interface DerivedMetrics {
  avgIssuesPerMonth: string;
  avgReleaseFrequency: string;
  busFactor: number;
  closedIssues: number;
  closedPRs: number;
  contributorsCount: number;
  creationDate: Date;
  daysSinceCreation: number;
  daysSinceLastPush: number;
  hasLicense: boolean;
  hasReadme: boolean;
  hasWebsite: boolean;
  issueResolutionRate: string;
  languageDistribution: Record<string, string>;
  lastPushDate: Date;
  openIssues: number;
  openPRs: number;
  prMergeRate: string;
  readmeLength: number;
  recentCommits: number;
  releaseCount: number;
  totalIssues: number;
}

/** Raw data collected from the GitHub API for one analysis */
interface RawRepositoryData {
  commits: CommitData[];
  contributors: ContributorData[];
  issues: IssueData[];
  languages: LanguageData;
  pullRequests: PullRequestData[];
  readme: null | ReadmeData;
  releases: ReleaseData[];
  repoData: RepositoryData;
}

const ARCHIVED_NOTICE =
  '🗄️ This repository is archived - it is read-only and no longer actively maintained';
const FORK_NOTICE =
  'ℹ️ This repository is a fork - metrics describe the fork, not the upstream project';

/**
 * Analyzes a GitHub repository and generates a quality score and insights
 */
export class RepositoryAnalyzer {
  private api: GitHubAPI;
  private repoName: string;
  private username: string;

  constructor(username: string, repoName: string, token: null | string = null) {
    this.username = username;
    this.repoName = repoName;
    this.api = new GitHubAPI(username, repoName, token);
  }

  /**
   * Analyze the repository and generate a comprehensive report
   * @param now Reference date for time-based metrics (injectable for tests)
   * @returns Promise with the analysis result
   */
  public async analyze(now: Date = new Date()): Promise<AnalysisResult> {
    try {
      const raw = await this.fetchRawData();
      debugLog('analysis', 'Raw API Data Fetched:', raw);

      const metrics = deriveMetrics(raw, now);
      const scoreInputs: ScoreInputs = {
        busFactor: metrics.busFactor,
        contributorsCount: metrics.contributorsCount,
        daysSinceLastUpdate: metrics.daysSinceLastPush,
        description: raw.repoData.description,
        forks: raw.repoData.forks_count,
        hasReadme: metrics.hasReadme,
        hasWebsite: metrics.hasWebsite,
        hasWiki: raw.repoData.has_wiki,
        issueResolutionRate: metrics.issueResolutionRate,
        license: metrics.hasLicense,
        prMergeRate: metrics.prMergeRate,
        readmeLength: metrics.readmeLength,
        recentCommits: metrics.recentCommits,
        stars: raw.repoData.stargazers_count,
      };
      const score = new ScoreCalculator(scoreInputs).calculate();

      return { ...this.buildResult(raw, metrics, score), scoreInputs };
    } catch (error) {
      errorLog('analysis', 'Error analyzing repository:', error);
      throw error;
    }
  }

  private buildInsights(
    raw: RawRepositoryData,
    m: DerivedMetrics
  ): { recommendations: string[]; strengths: string[] } {
    const { repoData } = raw;

    const strengths = StrengthsAnalyzer.identify(
      repoData.stargazers_count,
      repoData.forks_count,
      m.contributorsCount,
      m.busFactor,
      m.recentCommits,
      m.daysSinceLastPush,
      m.issueResolutionRate,
      m.prMergeRate,
      m.totalIssues,
      m.closedPRs,
      raw.releases,
      m.hasReadme,
      repoData.has_wiki,
      m.hasWebsite,
      m.readmeLength,
      m.hasLicense
    );

    const recommendations = RecommendationsAnalyzer.generate(
      repoData.description,
      m.hasReadme,
      m.readmeLength,
      repoData.has_wiki,
      m.hasWebsite,
      m.contributorsCount,
      m.busFactor,
      repoData.stargazers_count,
      m.issueResolutionRate,
      m.openPRs,
      m.closedPRs,
      m.openIssues,
      m.daysSinceLastPush,
      m.releaseCount,
      m.daysSinceCreation,
      m.avgReleaseFrequency,
      m.hasLicense
    );

    const notices = [
      ...(repoData.archived ? [ARCHIVED_NOTICE] : []),
      ...(repoData.fork ? [FORK_NOTICE] : []),
    ];

    return { recommendations: [...notices, ...recommendations], strengths };
  }

  private buildResult(
    raw: RawRepositoryData,
    m: DerivedMetrics,
    score: { details: ScoreDetails; total: string }
  ): AnalysisResult {
    const { repoData } = raw;
    const { recommendations, strengths } = this.buildInsights(raw, m);

    return {
      activityMessage: buildActivityMessage(m.daysSinceLastPush, m.recentCommits),
      categories: buildScoreCategories(score.details),
      description: repoData.description,
      hasCommunity: m.contributorsCount > 3 && m.busFactor > 1,
      hasReadme: m.hasReadme,
      hasWebsite: m.hasWebsite,
      hasWiki: repoData.has_wiki,
      isActive: (m.daysSinceLastPush < 30 && m.recentCommits > 0) || m.recentCommits > 5,
      isArchived: Boolean(repoData.archived),
      isFork: Boolean(repoData.fork),
      isPopular: repoData.stargazers_count > 100,
      isWellDocumented: (m.hasReadme && m.readmeLength > 300) || (m.hasWebsite && m.hasReadme),
      isWellMaintained: m.issueResolutionRate !== 'N/A' && parseFloat(m.issueResolutionRate) > 50,
      metrics: {
        avgIssuesPerMonth: m.avgIssuesPerMonth,
        avgReleaseFrequency: m.avgReleaseFrequency,
        busFactor: m.busFactor,
        closedIssues: m.closedIssues,
        closedPRs: m.closedPRs,
        contributors: m.contributorsCount,
        creationDate: m.creationDate.toLocaleDateString(),
        daysSinceLastUpdate: m.daysSinceLastPush,
        forks: repoData.forks_count,
        issueResolutionRate: formatRate(m.issueResolutionRate),
        languages: m.languageDistribution,
        lastUpdate: `${m.lastPushDate.toLocaleDateString()} (${m.daysSinceLastPush} days ago)`,
        license: repoData.license ? repoData.license.name : 'None',
        openIssues: m.openIssues,
        openPRs: m.openPRs,
        prMergeRate: formatRate(m.prMergeRate),
        recentCommits: m.recentCommits,
        releaseCount: m.releaseCount,
        repoAge: `${m.daysSinceCreation} days`,
        stars: repoData.stargazers_count,
        watchers: repoData.subscribers_count || repoData.watchers_count,
      },
      readmeLength: m.readmeLength,
      recommendations,
      repoName: `${this.username}/${this.repoName}`,
      score: score.total,
      strengths,
    };
  }

  private async fetchRawData(): Promise<RawRepositoryData> {
    const [repoData, issues, pullRequests, contributors, commits, releases, languages, readme] =
      await Promise.all([
        this.api.getRepositoryData(),
        this.api.getIssues(),
        this.api.getPullRequests(),
        this.api.getContributors(),
        this.api.getCommits(),
        this.api.getReleases(),
        this.api.getLanguages(),
        this.api.getReadme(),
      ]);

    return {
      commits: commits ?? [],
      contributors: contributors ?? [],
      issues: issues ?? [],
      languages: languages ?? {},
      pullRequests: pullRequests ?? [],
      readme,
      releases: releases ?? [],
      repoData,
    };
  }
}

function buildActivityMessage(daysSinceLastPush: number, recentCommits: number): string {
  const base = `Last updated ${daysSinceLastPush} days ago`;
  if (recentCommits > 0) return `${base}, ${recentCommits} recent commits`;
  if (daysSinceLastPush < 30) return `${base}, but no recent commits`;
  return `${base}, no recent activity`;
}

function buildLanguageDistribution(languages: LanguageData): Record<string, string> {
  const totalBytes = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (totalBytes === 0) return {};
  return Object.fromEntries(
    Object.entries(languages).map(([lang, bytes]) => [
      lang,
      `${((bytes / totalBytes) * 100).toFixed(2)}%`,
    ])
  );
}

function buildScoreCategories(details: ScoreDetails): ScoreCategory[] {
  return [
    {
      description: 'Based on star count and community adoption',
      name: 'Popularity',
      score: details.popularity.toFixed(2),
    },
    {
      description: 'Based on recency of pushes and development pace',
      name: 'Activity',
      score: details.activity.toFixed(2),
    },
    {
      description: 'Based on contributor count, forks, and bus factor',
      name: 'Community',
      score: details.community.toFixed(2),
    },
    {
      description: 'Based on issue resolution, PR handling, and licensing',
      name: 'Maintenance',
      score: details.maintenance.toFixed(2),
    },
    {
      description:
        'Based on README quality, website/wiki presence, and overall project documentation',
      name: 'Documentation',
      score: details.documentation.toFixed(2),
    },
  ];
}

/**
 * Derive all metrics from raw API data.
 * Issue/PR rates are computed on the fetched sample (most recent 100 items).
 */
function deriveMetrics(raw: RawRepositoryData, now: Date): DerivedMetrics {
  const { repoData } = raw;

  const creationDate = new Date(repoData.created_at);
  // pushed_at reflects code changes; updated_at also changes on stars/metadata edits
  const lastPushDate = new Date(repoData.pushed_at || repoData.updated_at);
  const daysSinceCreation = daysBetween(creationDate, now);

  const realIssues = excludePullRequests(raw.issues);
  const closedIssues = realIssues.filter(i => i.state === 'closed').length;
  const openPRs = raw.pullRequests.filter(pr => pr.state === 'open').length;
  // open_issues_count includes open PRs: subtract the ones we know about
  const openIssues = Math.max(0, repoData.open_issues_count - openPRs);
  const totalIssues = openIssues + closedIssues;

  const hasWebsite = Boolean(repoData.has_pages || (repoData.homepage ?? '').length > 0);

  return {
    avgIssuesPerMonth: calculateAvgIssuesPerMonth(totalIssues, daysSinceCreation),
    avgReleaseFrequency: calculateAvgReleaseInterval(raw.releases, now),
    busFactor: BusFactorCalculator.calculate(raw.contributors),
    closedIssues,
    closedPRs: raw.pullRequests.filter(pr => pr.state === 'closed').length,
    contributorsCount: raw.contributors.length,
    creationDate,
    daysSinceCreation,
    daysSinceLastPush: daysBetween(lastPushDate, now),
    hasLicense: repoData.license !== null && repoData.license !== undefined,
    hasReadme: raw.readme !== null,
    hasWebsite,
    issueResolutionRate: calculateIssueResolutionRate(realIssues),
    languageDistribution: buildLanguageDistribution(raw.languages),
    lastPushDate,
    openIssues,
    openPRs,
    prMergeRate: calculatePrMergeRate(raw.pullRequests),
    readmeLength: raw.readme?.size ?? 0,
    recentCommits: countRecentCommits(raw.commits, now),
    releaseCount: raw.releases.length,
    totalIssues,
  };
}

function formatRate(rate: string): string {
  return rate !== 'N/A' ? `${rate}%` : 'N/A';
}
