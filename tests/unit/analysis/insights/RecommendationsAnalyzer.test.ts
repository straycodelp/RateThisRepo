import { describe, expect, it } from 'vitest';

import { type InsightInputs, RecommendationsAnalyzer } from '@/analysis/insights';

/** A healthy repository with nothing to recommend */
const healthy: InsightInputs = {
  avgReleaseFrequency: '30',
  busFactor: 3,
  closedPRs: 50,
  contributorsCount: 10,
  contributorsUnavailable: false,
  daysSinceCreation: 1000,
  daysSinceLastUpdate: 5,
  description: 'A clear description of what the project does',
  forks: 100,
  hasLicense: true,
  hasReadme: true,
  hasWebsite: true,
  hasWiki: false,
  issueResolutionRate: '80.00',
  openIssues: 10,
  openPRs: 3,
  prMergeRate: '90.00',
  readmeLength: 2000,
  readmeUnavailable: false,
  readmeWords: null,
  recentCommits: 20,
  releaseCount: 12,
  releasesUnavailable: false,
  stars: 1000,
  totalIssues: 100,
};

const generate = (overrides: Partial<InsightInputs>) =>
  RecommendationsAnalyzer.generate({ ...healthy, ...overrides });

describe('RecommendationsAnalyzer', () => {
  it('has nothing to recommend for a healthy repository', () => {
    expect(generate({})).toEqual([]);
  });

  it.each<[string, Partial<InsightInputs>, string]>([
    ['missing description', { description: null }, 'No meaningful description'],
    ['short description', { description: 'x'.repeat(19) }, 'No meaningful description'],
    ['missing README', { hasReadme: false }, 'No README'],
    ['brief README', { readmeLength: 299 }, 'Very short README'],
    [
      'no documentation site for a growing team',
      { contributorsCount: 4, hasWebsite: false },
      'No documentation site linked',
    ],
    ['missing license', { hasLicense: false }, 'No license'],
    ['stale for 6 months', { daysSinceLastUpdate: 181, openIssues: 0 }, 'more than 6 months'],
    ['low activity', { daysSinceLastUpdate: 91, openIssues: 0 }, 'Low recent activity'],
    ['single contributor', { busFactor: 2, contributorsCount: 1 }, 'Single contributor'],
    ['bus factor risk', { busFactor: 1, stars: 51 }, 'High bus factor risk'],
    ['low issue resolution', { issueResolutionRate: '49.99' }, 'Low issue resolution'],
    ['PR backlog', { closedPRs: 5, openPRs: 6 }, 'Backlog of open pull requests'],
    ['no releases', { releaseCount: 0 }, 'No GitHub releases'],
    ['infrequent releases', { avgReleaseFrequency: '181' }, 'Infrequent releases'],
  ])('recommends action for %s', (_, overrides, expected) => {
    const recommendations = generate(overrides);
    expect(recommendations).toHaveLength(1);
    expect(recommendations[0]).toContain(expected);
  });

  it('flags open issues on an inactive project alongside the inactivity', () => {
    const recommendations = generate({ daysSinceLastUpdate: 91, openIssues: 1 });
    expect(recommendations).toHaveLength(2);
    expect(recommendations[1]).toContain('Open issues while no code has changed');
  });

  it.each<[string, Partial<InsightInputs>]>([
    ['unknown issue resolution', { issueResolutionRate: 'N/A' }],
    ['young repository without releases', { daysSinceCreation: 90, releaseCount: 0 }],
    ['unknown release frequency', { avgReleaseFrequency: 'N/A' }],
    ['popular repository with shared ownership', { busFactor: 2, stars: 10_000 }],
    ['few open PRs', { closedPRs: 0, openPRs: 5 }],
    [
      'an unknown contributors list',
      { busFactor: 1, contributorsCount: 0, contributorsUnavailable: true, stars: 1000 },
    ],
  ])('does not over-warn for %s', (_, overrides) => {
    expect(generate(overrides)).toEqual([]);
  });

  it('addresses the evaluator, not the repository owner', () => {
    const all = generate({
      daysSinceLastUpdate: 200,
      description: null,
      hasLicense: false,
      hasReadme: false,
      releaseCount: 0,
    });
    expect(all.join(' ')).not.toMatch(/\byour?\b|consider/i);
  });

  it('suggests a README only once when it is missing', () => {
    const recommendations = generate({ hasReadme: false, readmeLength: 0 });
    expect(recommendations.filter(r => r.includes('README'))).toHaveLength(1);
  });
});

describe('RecommendationsAnalyzer with missing data', () => {
  it('does not report a missing README or releases when the requests failed', () => {
    const messages = RecommendationsAnalyzer.generate({
      ...healthy,
      daysSinceCreation: 1000,
      hasReadme: false,
      readmeLength: 0,
      readmeUnavailable: true,
      releaseCount: 0,
      releasesUnavailable: true,
    });
    expect(messages.join(' ')).not.toMatch(/No README|No GitHub releases/);
  });
});
