import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepositoryAnalyzer } from '@/utils/repository-analyzer';

const NOW = new Date('2023-01-10T00:00:00Z');

const defaultRepoData = () => ({
  archived: false,
  created_at: '2020-01-01T00:00:00Z',
  default_branch: 'main',
  description: 'Test repository description',
  fork: false,
  forks_count: 20,
  has_pages: false,
  has_wiki: true,
  homepage: 'https://example.com',
  license: { name: 'MIT' },
  name: 'test-repo',
  open_issues_count: 5,
  owner: { login: 'test-user' },
  pushed_at: '2023-01-01T00:00:00Z',
  stargazers_count: 100,
  subscribers_count: 15,
  updated_at: '2023-01-09T00:00:00Z',
  watchers_count: 15,
});

// Mutable fixture shared with the mocked GitHubAPI
const fixture = vi.hoisted(() => ({
  issues: [] as unknown[],
  pullRequests: [] as unknown[],
  readme: null as null | { name: string; path: string; size: number },
  releases: [] as unknown[],
  repoData: {} as Record<string, unknown>,
}));

vi.mock('@/utils/github-api', () => ({
  GitHubAPI: class {
    countCommitsSince() {
      return Promise.resolve(1);
    }
    getCommunityFiles() {
      return Promise.resolve(null);
    }
    getContributors() {
      return Promise.resolve([
        { contributions: 50, login: 'user1' },
        { contributions: 25, login: 'user2' },
        { contributions: 10, login: 'user3' },
      ]);
    }
    getIssues() {
      return Promise.resolve(fixture.issues);
    }
    getLanguages() {
      return Promise.resolve({ HTML: 2000, JavaScript: 10000, TypeScript: 5000 });
    }
    getLatestCommitDate() {
      return Promise.resolve(null);
    }
    getPullRequests() {
      return Promise.resolve(fixture.pullRequests);
    }
    getReadme() {
      return Promise.resolve(fixture.readme);
    }
    getReleases() {
      return Promise.resolve(fixture.releases);
    }
    getRepositoryData() {
      return Promise.resolve(fixture.repoData);
    }
    // Search unavailable: these tests exercise the sampled-list figures
    searchIssueCount() {
      return Promise.reject(new Error('search unavailable'));
    }
  },
}));

vi.mock('@/analysis/insights', () => ({
  RecommendationsAnalyzer: { generate: () => ['Recommendation 1', 'Recommendation 2'] },
  StrengthsAnalyzer: { identify: () => ['Strength 1', 'Strength 2'] },
}));

vi.mock('@/utils/bus-factor', () => ({
  BusFactorCalculator: { calculate: () => 2 },
}));

describe('RepositoryAnalyzer', () => {
  let analyzer: RepositoryAnalyzer;

  beforeEach(() => {
    analyzer = new RepositoryAnalyzer('test-user', 'test-repo');
    fixture.repoData = defaultRepoData();
    fixture.readme = { name: 'README.md', path: 'README.md', size: 1200 };
    fixture.issues = [
      { state: 'open' },
      { state: 'closed' },
      { state: 'closed' },
      // Pull requests returned by /issues must be ignored
      { pull_request: { url: 'x' }, state: 'open' },
      { pull_request: { url: 'x' }, state: 'open' },
    ];
    fixture.pullRequests = [
      { merged_at: null, state: 'open' },
      { merged_at: '2022-01-01T00:00:00Z', state: 'closed' },
      { merged_at: '2022-01-01T00:00:00Z', state: 'closed' },
    ];
    fixture.releases = [
      { published_at: '2022-12-01T00:00:00Z', tag_name: 'v1.1.0' },
      { published_at: '2022-11-01T00:00:00Z', tag_name: 'v1.0.0' },
    ];
  });

  it('returns a complete analysis result', async () => {
    const result = await analyzer.analyze(NOW);

    expect(result.repoName).toBe('test-user/test-repo');
    expect(result.metrics).toHaveProperty('stars', 100);
    expect(result.categories.map(c => c.name)).toEqual([
      'Popularity',
      'Activity',
      'Community',
      'Maintenance',
      'Documentation',
    ]);
    expect(result.strengths).toEqual(['Strength 1', 'Strength 2']);
    expect(result.recommendations).toEqual(['Recommendation 1', 'Recommendation 2']);
  });

  it('measures activity from the last push, not from metadata updates', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.metrics.daysSinceLastUpdate).toBe(9);
  });

  it('excludes pull requests from issue metrics', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.metrics.issueResolutionRate).toBe('66.67%');
    expect(result.metrics.closedIssues).toBe(2);
    // open_issues_count (5) includes the 1 open PR
    expect(result.metrics.openIssues).toBe(4);
  });

  it('computes release frequency from the gaps between releases', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.metrics.avgReleaseFrequency).toBe('30');
  });

  it('counts only commits within the recent window', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.metrics.recentCommits).toBe(1);
  });

  it('uses the README returned by the API', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.hasReadme).toBe(true);
    expect(result.readmeLength).toBe(1200);
  });

  it('handles repositories without README', async () => {
    fixture.readme = null;
    const result = await analyzer.analyze(NOW);
    expect(result.hasReadme).toBe(false);
    expect(result.readmeLength).toBe(0);
  });

  it('flags archived repositories and forks', async () => {
    fixture.repoData = { ...defaultRepoData(), archived: true, fork: true };
    const result = await analyzer.analyze(NOW);

    expect(result.isArchived).toBe(true);
    expect(result.isFork).toBe(true);
    expect(result.recommendations[0]).toMatch(/archived/i);
    expect(result.recommendations[1]).toMatch(/fork/i);
  });

  it('stores the raw score inputs so the score can be recomputed', async () => {
    const result = await analyzer.analyze(NOW);
    expect(result.scoreInputs).toMatchObject({
      daysSinceLastUpdate: 9,
      hasReadme: true,
      issueResolutionRate: '66.67',
      stars: 100,
    });
  });

  it('does not produce Infinity for brand-new repositories', async () => {
    fixture.repoData = { ...defaultRepoData(), created_at: '2023-01-10T00:00:00Z' };
    const result = await analyzer.analyze(NOW);
    expect(Number.isFinite(parseFloat(result.metrics.avgIssuesPerMonth))).toBe(true);
  });
});
