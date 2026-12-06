import { RecommendationsAnalyzer, StrengthsAnalyzer } from '@/analysis/insights';
import { type AnalysisResult, type ScoreCategory } from '@/interfaces/analysis.interface';
import {
  type ForkInfo,
  type MissingData,
  type RepositorySnapshot,
} from '@/interfaces/snapshot.interface';
import { formatCount } from '@/ui/helpers/indicator-status';

import {
  adjustedRates,
  buildActivityMessage,
  buildInsightInputs,
  buildScoreCategories,
  buildScoreInputs,
  type DerivedMetrics,
  deriveMetrics,
  formatRate,
  hasDocumentationSite,
  isWellMaintained,
  withExternalContributionWorkflow,
} from './analysis-builders';
import { withForkOwnData } from './fork-own-data';
import { ScoreCalculator, type ScoreResult } from './score-calculator';

const UNLISTABLE_CONTRIBUTORS_NOTICE =
  'ℹ️ GitHub does not list contributors for repositories this large - community metrics assume a very large contributor base';

const OUTSIDE_GITHUB_NOTICE =
  'ℹ️ This project takes code contributions outside GitHub (pull requests are closed without merging) - its merge rate is left out of the maintenance score';

const ARCHIVED_NOTICE =
  '🗄️ This repository is archived - it is read-only and no longer actively maintained';

const DEPRECATED_NOTICE = '🗄️ The README declares this project deprecated or no longer maintained';
/**
 * Score a repository snapshot: metrics, category scores, indicators and insights.
 * Pure: the same snapshot and date always give the same result.
 * @param snapshot Data fetched from GitHub (REST or GraphQL)
 * @param repoName "owner/repo" as shown in the result
 * @param now Reference date for time-based metrics
 */
export function analyzeSnapshot(
  snapshot: RepositorySnapshot,
  repoName: string,
  now: Date
): AnalysisResult {
  const s = withForkOwnData(withExternalContributionWorkflow(snapshot));
  const metrics = deriveMetrics(s, now);
  const scoreInputs = buildScoreInputs(s, metrics);
  const score = new ScoreCalculator(scoreInputs).calculate();

  const notRated = notRatedReason(s.forkOf);
  if (notRated) {
    // Only the fork's own stars are its own: everything else is the original's
    const result = buildResult(s, metrics, score, repoName);
    return {
      ...result,
      categories: result.categories.map(c =>
        c.name === 'Popularity'
          ? c
          : {
              description: `Not rated: inherited from ${s.forkOf?.parent}`,
              name: c.name,
              score: 'N/A',
            }
      ),
      inactivityFactor: 1,
      isActive: false,
      isWellDocumented: false,
      isWellMaintained: false,
      notRated,
      recommendations: [`ℹ️ ${notRated}`],
      score: 'N/A',
      scoreInputs,
      strengths: [],
    };
  }
  return { ...buildResult(s, metrics, score, repoName), scoreInputs };
}

/** A fork without commits of its own has nothing of its own to rate */
export function notRatedReason(forkOf: ForkInfo | undefined): null | string {
  return forkOf?.aheadBy === 0
    ? `Copy of ${forkOf.parent} without changes of its own: rate the original instead`
    : null;
}

function buildInsights(
  s: RepositorySnapshot,
  m: DerivedMetrics
): { recommendations: string[]; strengths: string[] } {
  const inputs = buildInsightInputs(s, m);
  const strengths = StrengthsAnalyzer.identify(inputs);
  const recommendations = RecommendationsAnalyzer.generate(inputs);

  const notices = [
    ...(s.repo.archived ? [ARCHIVED_NOTICE] : s.readme?.deprecated ? [DEPRECATED_NOTICE] : []),
    ...(s.repo.fork ? [s.forkOf ? forkNotice(s.forkOf, s.forkContributors) : FORK_NOTICE] : []),
    ...(s.contributors === null ? [UNLISTABLE_CONTRIBUTORS_NOTICE] : []),
    ...(s.contributionsOutsideGitHub ? [OUTSIDE_GITHUB_NOTICE] : []),
    ...(s.missingData?.length ? [missingDataNotice(s.missingData)] : []),
  ];

  return { recommendations: [...notices, ...recommendations], strengths };
}

function buildResult(
  s: RepositorySnapshot,
  m: DerivedMetrics,
  score: ScoreResult,
  repoName: string
): AnalysisResult {
  const { recommendations, strengths } = buildInsights(s, m);
  const commitsUnavailable = s.missingData?.includes('recent commits') ?? false;
  const resolutionRate = s.issues.resolutionRate;

  return {
    activityMessage: buildActivityMessage(m.daysSinceLastPush, s.recentCommits, commitsUnavailable),
    categories: withOwnCommunity(buildScoreCategories(score.details, score.parts), s),
    contributorFiles: s.community ?? null,
    // Some secondary data could not be retrieved: cached only briefly
    dataIncomplete: (s.missingData?.length ?? 0) > 0,
    description: s.repo.description,
    ...(s.forkOf
      ? {
          fork: {
            aheadBy: s.forkOf.aheadBy,
            behindBy: s.forkOf.behindBy,
            parent: s.forkOf.parent,
          },
        }
      : {}),
    hasCommunity: m.contributorsCount > 3 && m.busFactor > 1,
    hasReadme: m.hasReadme,
    hasWebsite: hasDocumentationSite(s),
    hasWiki: s.repo.hasWiki,
    inactivityFactor: score.inactivityFactor,
    // Without the commit count, judge on push recency alone
    isActive: commitsUnavailable
      ? m.daysSinceLastPush < 30
      : (m.daysSinceLastPush < 30 && s.recentCommits > 0) || s.recentCommits > 5,
    isArchived: s.repo.archived,
    isFork: s.repo.fork,
    isPopular: s.repo.stars > 100,
    // Same verdict as the Documentation category
    isWellDocumented: score.details.documentation >= WELL_DOCUMENTED_MIN_SCORE,
    isWellMaintained: isWellMaintained(adjustedRates(s).issues, adjustedRates(s).pullRequests),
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
    metricsExact: s.issues.exact && s.pullRequests.exact,
    metricsSource: s.source,
    readmeLength: m.readmeLength,
    readmeWords: s.readme?.words,
    recommendations,
    repoName,
    score: score.total,
    strengths,
  };
}

/** Documentation score (out of 20) from which the indicator is good */
const WELL_DOCUMENTED_MIN_SCORE = 14;

/** A fork whose original could not be identified */
const FORK_NOTICE =
  "ℹ️ This repository is a fork - contributor figures may include the original project's history";

/** A fork with commits of its own: how far it has diverged, and how its community is measured */
function forkNotice(
  { aheadBy, behindBy, parent }: ForkInfo,
  contributors: RepositorySnapshot['forkContributors']
): string {
  const divergence =
    aheadBy === null || behindBy === null
      ? ''
      : `: ${formatCount(aheadBy)} commits ahead, ${formatCount(behindBy)} behind`;
  const community = {
    own: 'community figures count the contributors to its own commits',
    unknown: `its own contributors cannot be told apart from those of ${parent}, so the community is not measured`,
  };
  const detail = contributors
    ? community[contributors]
    : `contributor figures include the history of ${parent}`;
  return `ℹ️ Fork of ${parent}${divergence} - ${detail}`;
}

function missingDataNotice(missing: MissingData[]): string {
  return `ℹ️ Some data could not be retrieved from GitHub (${missing.join(', ')}) - related metrics may be underestimated`;
}

/** A fork's Community description says whose contributors were counted, or why none were */
function withOwnCommunity(categories: ScoreCategory[], s: RepositorySnapshot): ScoreCategory[] {
  const description =
    s.forkContributors === 'own'
      ? "Based on the contributors to the fork's own commits, forks, and bus factor"
      : s.forkContributors === 'unknown' && s.forkOf
        ? `Not measurable: the fork's own contributors cannot be told apart from those of ${s.forkOf.parent}`
        : null;
  if (description === null) return categories;
  return categories.map(c => (c.name === 'Community' ? { ...c, description } : c));
}
