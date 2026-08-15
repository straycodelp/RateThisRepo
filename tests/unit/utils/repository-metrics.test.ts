import {
  CommitData,
  IssueData,
  PullRequestData,
  ReleaseData,
} from '@/interfaces/repository.interface';
import {
  calculateAvgIssuesPerMonth,
  calculateAvgReleaseInterval,
  calculateIssueResolutionRate,
  calculatePrMergeRate,
  countRecentCommits,
  daysBetween,
  excludePullRequests,
} from '@/utils/repository-metrics';
import { describe, expect, it } from 'vitest';

const NOW = new Date('2025-06-01T00:00:00Z');

const issue = (state: 'closed' | 'open', isPr = false): IssueData => ({
  closed_at: null,
  created_at: '2025-01-01T00:00:00Z',
  id: Math.random(),
  number: 1,
  state,
  title: 't',
  updated_at: '2025-01-01T00:00:00Z',
  ...(isPr ? { pull_request: { url: 'https://api.github.com/x' } } : {}),
});

const pr = (state: 'closed' | 'open', merged: boolean): PullRequestData => ({
  closed_at: null,
  created_at: '2025-01-01T00:00:00Z',
  id: Math.random(),
  merged_at: merged ? '2025-01-02T00:00:00Z' : null,
  number: 1,
  state,
  title: 't',
  updated_at: '2025-01-01T00:00:00Z',
});

const release = (publishedAt: null | string): ReleaseData => ({
  created_at: publishedAt ?? '2025-01-01T00:00:00Z',
  id: Math.random(),
  name: 'r',
  published_at: publishedAt,
  tag_name: 'v',
});

const commit = (date: string): CommitData => ({
  commit: { author: { date, email: 'a@b.c', name: 'a' }, message: 'm' },
  sha: 'x',
});

describe('daysBetween', () => {
  it('returns whole days elapsed', () => {
    expect(daysBetween(new Date('2025-05-01T00:00:00Z'), NOW)).toBe(31);
  });

  it('never returns a negative value', () => {
    expect(daysBetween(new Date('2026-01-01T00:00:00Z'), NOW)).toBe(0);
  });
});

describe('excludePullRequests', () => {
  it('drops items returned by /issues that are actually pull requests', () => {
    const items = [issue('open'), issue('closed', true), issue('closed')];
    expect(excludePullRequests(items)).toHaveLength(2);
  });
});

describe('calculateIssueResolutionRate', () => {
  it('computes closed / total on real issues only', () => {
    const items = [issue('open'), issue('closed'), issue('closed'), issue('closed', true)];
    expect(calculateIssueResolutionRate(items)).toBe('66.67');
  });

  it('returns N/A when there are no issues', () => {
    expect(calculateIssueResolutionRate([issue('open', true)])).toBe('N/A');
    expect(calculateIssueResolutionRate([])).toBe('N/A');
  });
});

describe('calculatePrMergeRate', () => {
  it('computes merged / closed', () => {
    expect(calculatePrMergeRate([pr('closed', true), pr('closed', false), pr('open', false)])).toBe(
      '50.00'
    );
  });

  it('returns N/A when no PR was closed', () => {
    expect(calculatePrMergeRate([pr('open', false)])).toBe('N/A');
  });
});

describe('calculateAvgReleaseInterval', () => {
  it('returns N/A without published releases', () => {
    expect(calculateAvgReleaseInterval([], NOW)).toBe('N/A');
    expect(calculateAvgReleaseInterval([release(null)], NOW)).toBe('N/A');
  });

  it('returns days since the only release', () => {
    expect(calculateAvgReleaseInterval([release('2025-05-01T00:00:00Z')], NOW)).toBe('31');
  });

  it('averages the gaps between releases, not the repository age', () => {
    const releases = [
      release('2025-03-01T00:00:00Z'),
      release('2025-01-30T00:00:00Z'),
      release('2025-01-01T00:00:00Z'),
      release(null), // draft: ignored
    ];
    // 59 days between first and last, over 2 intervals
    expect(calculateAvgReleaseInterval(releases, NOW)).toBe('30');
  });
});

describe('calculateAvgIssuesPerMonth', () => {
  it('does not divide by zero for brand-new repositories', () => {
    expect(calculateAvgIssuesPerMonth(5, 0)).toBe('5.00');
  });

  it('normalises by months of age', () => {
    expect(calculateAvgIssuesPerMonth(30, 300)).toBe('3.00');
  });

  it('returns 0 without issues', () => {
    expect(calculateAvgIssuesPerMonth(0, 100)).toBe('0');
  });
});

describe('countRecentCommits', () => {
  it('counts commits within the last 30 days', () => {
    const commits = [
      commit('2025-05-31T00:00:00Z'),
      commit('2025-05-02T00:00:00Z'),
      commit('2025-04-01T00:00:00Z'),
    ];
    expect(countRecentCommits(commits, NOW)).toBe(2);
  });
});
