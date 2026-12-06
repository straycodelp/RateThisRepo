import { describe, expect, it } from 'vitest';

import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';
import {
  adjustedRates,
  deriveMetrics,
  isWellMaintained,
  withExternalContributionWorkflow,
} from '@/utils/analysis-builders';

const snapshot = (overrides: {
  contributors?: RepositorySnapshot['contributors'];
  hasIssues?: boolean;
  issues?: Partial<RepositorySnapshot['issues']>;
  pullRequests?: Partial<RepositorySnapshot['pullRequests']>;
}): RepositorySnapshot => ({
  contributors: overrides.contributors ?? [],
  issues: { closed: 0, exact: true, open: 0, resolutionRate: 'N/A', ...overrides.issues },
  languages: {},
  pullRequests: { closed: 0, exact: true, mergeRate: 'N/A', open: 0, ...overrides.pullRequests },
  readme: { size: 1000 },
  recentCommits: 0,
  releases: { publishedDates: [], total: 0 },
  repo: {
    archived: false,
    createdAt: '2020-01-01T00:00:00Z',
    description: null,
    fork: false,
    forks: 0,
    hasIssues: overrides.hasIssues ?? true,
    hasWebsite: false,
    hasWiki: false,
    lastCommitAt: '2026-01-01T00:00:00Z',
    licenseName: null,
    pushedAt: '2026-01-01T00:00:00Z',
    stars: 0,
    watchers: 0,
  },
  source: 'graphql',
});

describe('isWellMaintained', () => {
  it('averages the rates that could be measured', () => {
    expect(isWellMaintained('80.00', '30.00')).toBe(true);
    expect(isWellMaintained('40.00', '50.00')).toBe(false);
  });

  it('uses the merge rate alone when issues are disabled', () => {
    expect(isWellMaintained('N/A', '75.00')).toBe(true);
    expect(isWellMaintained('N/A', '20.00')).toBe(false);
  });

  it('is false when nothing could be measured', () => {
    expect(isWellMaintained('N/A', 'N/A')).toBe(false);
  });
});

describe('withExternalContributionWorkflow', () => {
  it('leaves out the merge rate of projects that review code elsewhere, issues enabled or not', () => {
    const golang = snapshot({ pullRequests: { closed: 5014, mergeRate: '0.02' } });
    const result = withExternalContributionWorkflow(golang);
    expect(result.contributionsOutsideGitHub).toBe(true);
    expect(result.pullRequests.mergeRate).toBe('N/A');

    const mirror = snapshot({ hasIssues: false, pullRequests: { closed: 76, mergeRate: '0.00' } });
    expect(withExternalContributionWorkflow(mirror).contributionsOutsideGitHub).toBe(true);
  });

  it('needs a large sample: a fork or small project with a few rejected PRs is not one', () => {
    const fork = snapshot({ hasIssues: false, pullRequests: { closed: 1, mergeRate: '0.00' } });
    expect(withExternalContributionWorkflow(fork)).toBe(fork);
    const small = snapshot({ pullRequests: { closed: 20, mergeRate: '0.00' } });
    expect(withExternalContributionWorkflow(small)).toBe(small);
  });
});

describe('deriveMetrics', () => {
  it('leaves bots out of the contributor count and the bus factor', () => {
    const metrics = deriveMetrics(
      snapshot({
        contributors: [
          { contributions: 500, id: 1, login: 'dependabot[bot]' },
          { contributions: 100, id: 2, login: 'alice' },
          { contributions: 90, id: 3, login: 'bob' },
        ],
      }),
      new Date('2026-06-01T00:00:00Z')
    );
    expect(metrics.contributorsCount).toBe(2);
  });
});

describe('adjustedRates', () => {
  it('applies the same small-sample adjustment as the maintenance score', () => {
    const rates = adjustedRates(
      snapshot({
        issues: { closed: 1, open: 0, resolutionRate: '100.00' },
        pullRequests: { closed: 0, mergeRate: 'N/A' },
      })
    );
    // (100 x 1 + 75 x 5) / 6
    expect(rates.issues).toBe('79.17');
    expect(rates.pullRequests).toBe('N/A');
  });
});
