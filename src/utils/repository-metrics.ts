import {
  CommitData,
  IssueData,
  PullRequestData,
  ReleaseData,
} from '@/interfaces/repository.interface';

/**
 * Pure helpers that derive repository metrics from raw GitHub API data.
 *
 * Note: list endpoints are fetched with a single page (max 100 items), so
 * rates are computed on that recent sample, never by mixing sample counts
 * with repository-wide totals.
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DAYS_PER_MONTH = 30;
export const RECENT_COMMITS_WINDOW_DAYS = 30;

/** Issues opened per month over the repository lifetime (at least one month) */
export function calculateAvgIssuesPerMonth(totalIssues: number, daysSinceCreation: number): string {
  if (totalIssues <= 0) return '0';
  const months = Math.max(1, daysSinceCreation / DAYS_PER_MONTH);
  return (totalIssues / months).toFixed(2);
}

/**
 * Average number of days between published releases.
 * With a single release, returns the days since that release.
 */
export function calculateAvgReleaseInterval(releases: ReleaseData[], now: Date): string {
  return calculateAvgReleaseIntervalFromDates(
    releases.map(r => r.published_at).filter((d): d is string => typeof d === 'string'),
    now
  );
}

/**
 * Average number of days between publication dates (ISO strings).
 * With a single date, returns the days since that date.
 */
export function calculateAvgReleaseIntervalFromDates(publishedDates: string[], now: Date): string {
  const dates = publishedDates
    .map(d => new Date(d).getTime())
    .filter(t => Number.isFinite(t))
    .sort((a, b) => a - b);

  if (dates.length === 0) return 'N/A';
  if (dates.length === 1) return `${daysBetween(new Date(dates[0]), now)}`;

  const spanDays = (dates[dates.length - 1] - dates[0]) / MS_PER_DAY;
  return (spanDays / (dates.length - 1)).toFixed(0);
}

/** Percentage of closed issues in the sample, or 'N/A' when there are none */
export function calculateIssueResolutionRate(items: IssueData[]): string {
  const issues = excludePullRequests(items);
  if (issues.length === 0) return 'N/A';
  const closed = issues.filter(i => i.state === 'closed').length;
  return ((closed / issues.length) * 100).toFixed(2);
}

/** Percentage of closed pull requests that were merged, or 'N/A' */
export function calculatePrMergeRate(pullRequests: PullRequestData[]): string {
  const closed = pullRequests.filter(pr => pr.state === 'closed');
  if (closed.length === 0) return 'N/A';
  const merged = closed.filter(pr => pr.merged_at !== null).length;
  return ((merged / closed.length) * 100).toFixed(2);
}

/** Commits authored within the recent window */
export function countRecentCommits(
  commits: CommitData[],
  now: Date,
  windowDays: number = RECENT_COMMITS_WINDOW_DAYS
): number {
  return commits.filter(c => {
    const date = new Date(c.commit.author.date);
    return Number.isFinite(date.getTime()) && daysBetween(date, now) <= windowDays;
  }).length;
}

/** Whole days elapsed between two dates (never negative) */
export function daysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY));
}

/** The /issues endpoint also returns pull requests: keep only real issues */
export function excludePullRequests(items: IssueData[]): IssueData[] {
  return items.filter(item => item.pull_request === undefined || item.pull_request === null);
}
