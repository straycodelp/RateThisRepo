import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RepositoryAnalyzer } from '@/utils/repository-analyzer';

const NOW = new Date('2023-01-10T00:00:00Z');

const rest = vi.hoisted(() => ({
  compareWith: vi.fn(),
  countCommitsSince: vi.fn(),
  getCommunityFiles: vi.fn(),
  getContributors: vi.fn(),
  getIssues: vi.fn(),
  getLanguages: vi.fn(),
  getLatestCommitDate: vi.fn(),
  getPullRequests: vi.fn(),
  getReadme: vi.fn(),
  getReleases: vi.fn(),
  getRepositoryData: vi.fn(),
  searchIssueCount: vi.fn(),
}));

// Keep the real GitHubApiError (needed by the GraphQL client), mock REST calls
vi.mock('@/utils/github-api', async importOriginal => {
  const original = await importOriginal<typeof import('@/utils/github-api')>();
  return {
    ...original,
    GitHubAPI: class {
      compareWith = rest.compareWith;
      countCommitsSince = rest.countCommitsSince;
      getCommunityFiles = rest.getCommunityFiles;
      getContributors = rest.getContributors;
      getIssues = rest.getIssues;
      getLanguages = rest.getLanguages;
      getLatestCommitDate = rest.getLatestCommitDate;
      getPullRequests = rest.getPullRequests;
      getReadme = rest.getReadme;
      getReleases = rest.getReleases;
      getRepositoryData = rest.getRepositoryData;
      searchIssueCount = rest.searchIssueCount;
    },
  };
});

const graphqlRepository = {
  closedIssues: { totalCount: 900 },
  closedPRs: { totalCount: 20 },
  createdAt: '2020-01-01T00:00:00Z',
  defaultBranchRef: { target: { history: { totalCount: 150 } } },
  description: 'From GraphQL',
  forkCount: 300,
  hasWikiEnabled: true,
  homepageUrl: '',
  isArchived: false,
  isFork: false,
  languages: { edges: [{ node: { name: 'Go' }, size: 100 }] },
  licenseInfo: { name: 'Apache License 2.0' },
  mergedPRs: { totalCount: 180 },
  openIssues: { totalCount: 100 },
  openPRs: { totalCount: 12 },
  pushedAt: '2023-01-08T00:00:00Z',
  releases: { nodes: [{ isDraft: false, publishedAt: '2022-12-01T00:00:00Z' }], totalCount: 40 },
  stargazerCount: 25000,
  watchers: { totalCount: 400 },
};

const defaultRestRepo = () => ({
  archived: false,
  created_at: '2020-01-01T00:00:00Z',
  description: 'From REST',
  fork: false,
  forks_count: 1,
  has_pages: false,
  has_wiki: false,
  homepage: null,
  license: null,
  open_issues_count: 0,
  pushed_at: '2023-01-08T00:00:00Z',
  stargazers_count: 1,
  watchers_count: 1,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('RepositoryAnalyzer with a token', () => {
  beforeEach(() => {
    Object.values(rest).forEach(fn => fn.mockReset());
    rest.getContributors.mockResolvedValue([
      { contributions: 50, id: 1, login: 'a' },
      { contributions: 50, id: 2, login: 'b' },
    ]);
    rest.getCommunityFiles.mockResolvedValue(null);
    rest.getReadme.mockResolvedValue({ size: 4000, words: 600 });
    rest.getRepositoryData.mockResolvedValue(defaultRestRepo());
    for (const fn of [rest.getIssues, rest.getPullRequests, rest.getReleases]) {
      fn.mockResolvedValue([]);
    }
    rest.getLanguages.mockResolvedValue({});
    // Defaults: exact commit count available, search unavailable (sampled figures)
    rest.countCommitsSince.mockResolvedValue(0);
    rest.getLatestCommitDate.mockResolvedValue(null);
    rest.searchIssueCount.mockRejectedValue(new Error('search unavailable'));
  });

  it('uses GraphQL plus two REST calls and reports exact metrics', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ data: { repository: graphqlRepository } }));
    const analyzer = new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn);

    const result = await analyzer.analyze(NOW);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(rest.getContributors).toHaveBeenCalledTimes(1);
    expect(rest.getReadme).toHaveBeenCalledTimes(1);
    expect(rest.getRepositoryData).not.toHaveBeenCalled();
    expect(rest.getIssues).not.toHaveBeenCalled();

    expect(result.metricsSource).toBe('graphql');
    expect(result.description).toBe('From GraphQL');
    expect(result.metrics.issueResolutionRate).toBe('90.00%');
    expect(result.metrics.prMergeRate).toBe('90.00%');
    expect(result.metrics.recentCommits).toBe(150);
    expect(result.metrics.releaseCount).toBe(40);
    expect(result.scoreInputs?.recentCommits).toBe(150);
  });

  it('asks GraphQL for commits since the start of the recent window', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ data: { repository: graphqlRepository } }));
    await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).analyze(NOW);

    const { variables } = JSON.parse(fetchFn.mock.calls[0]?.[1].body);
    expect(variables.since).toBe('2022-12-11T00:00:00.000Z');
  });

  it('falls back to REST when GraphQL returns unexpected data', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ errors: [{ message: 'schema changed' }] }));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).analyze(NOW);

    expect(result.metricsSource).toBe('rest');
    expect(result.description).toBe('From REST');
    expect(rest.getRepositoryData).toHaveBeenCalled();
  });

  it('falls back to REST on GraphQL server errors', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({}, 502));
    const result = await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).analyze(NOW);
    expect(result.metricsSource).toBe('rest');
  });

  it('does not fall back when the token is rejected', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ message: 'Bad credentials' }, 401));

    await expect(
      new RepositoryAnalyzer('o', 'r', 'ghp_bad', fetchFn).analyze(NOW)
    ).rejects.toMatchObject({ status: 401 });
    expect(rest.getRepositoryData).not.toHaveBeenCalled();
  });

  it('treats contributors GitHub refuses to list as a very large community', async () => {
    rest.getContributors.mockResolvedValue(null);
    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.scoreInputs?.contributorsCount).toBe(100);
    expect(result.scoreInputs?.busFactor).toBe(4);
    expect(result.recommendations.some(r => /does not list contributors/i.test(r))).toBe(true);
  });

  it('handles empty repositories without failing', async () => {
    rest.getContributors.mockResolvedValue([]);
    rest.getReadme.mockResolvedValue(null);
    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.metrics.contributors).toBe(0);
    expect(result.metrics.recentCommits).toBe(0);
    expect(Number.isFinite(parseFloat(result.score))).toBe(true);
  });

  it('degrades gracefully when secondary endpoints fail (e.g. huge repositories)', async () => {
    const { GitHubApiError } = await import('@/utils/github-api');
    rest.getPullRequests.mockRejectedValue(new GitHubApiError(404, 'Not Found'));
    rest.countCommitsSince.mockRejectedValue(new GitHubApiError(429, 'heavy server load'));

    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.metrics.openPRs).toBe(0);
    expect(result.metrics.recentCommits).toBe(0);
    const notice = result.recommendations.find(r => /could not be retrieved/i.test(r));
    expect(notice).toMatch(/pull requests/);
    expect(notice).toMatch(/recent commits/);
  });

  it('does not report unknown recent commits as inactivity', async () => {
    const { GitHubApiError } = await import('@/utils/github-api');
    rest.countCommitsSince.mockRejectedValue(new GitHubApiError(500, 'server error'));
    // Pushed 2 days before NOW
    rest.getRepositoryData.mockResolvedValue({
      ...defaultRestRepo(),
      pushed_at: '2023-01-08T00:00:00Z',
    });

    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.activityMessage).not.toMatch(/no recent (activity|commits)/);
    expect(result.activityMessage).toMatch(/unavailable/);
    expect(result.isActive).toBe(true);
  });

  it('still fails when the rate limit is exhausted or the token is rejected', async () => {
    const { GitHubApiError } = await import('@/utils/github-api');
    rest.countCommitsSince.mockRejectedValue(new GitHubApiError(403, 'rate limit', true));
    await expect(
      new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW)
    ).rejects.toMatchObject({ isRateLimit: true });

    rest.countCommitsSince.mockRejectedValue(new GitHubApiError(401, 'bad token'));
    await expect(
      new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW)
    ).rejects.toMatchObject({ status: 401 });
  });

  it('fails when the main repository data is unavailable', async () => {
    const { GitHubApiError } = await import('@/utils/github-api');
    rest.getRepositoryData.mockRejectedValue(new GitHubApiError(404, 'Not Found'));
    await expect(
      new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW)
    ).rejects.toMatchObject({ status: 404 });
  });

  describe('without a token: exact counts from Search and Link headers', () => {
    const counts: Record<string, number> = {
      'is:issue is:closed': 900,
      'is:issue is:open': 100,
      'is:pr is:closed': 200,
      'is:pr is:merged': 180,
      'is:pr is:open': 12,
    };

    beforeEach(() => {
      rest.getRepositoryData.mockResolvedValue({
        ...defaultRestRepo(),
        full_name: 'new-owner/renamed',
      });
      rest.searchIssueCount.mockImplementation(async (_name: string, q: string) => counts[q]);
      rest.countCommitsSince.mockResolvedValue(150);
    });

    it('matches the GraphQL figures without listing issues or pull requests', async () => {
      const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

      expect(result.metricsSource).toBe('rest');
      expect(result.metricsExact).toBe(true);
      expect(result.metrics.issueResolutionRate).toBe('90.00%');
      expect(result.metrics.prMergeRate).toBe('90.00%');
      expect(result.metrics.openIssues).toBe(100);
      expect(result.metrics.openPRs).toBe(12);
      expect(result.metrics.recentCommits).toBe(150);
      expect(rest.getIssues).not.toHaveBeenCalled();
      expect(rest.getPullRequests).not.toHaveBeenCalled();
    });

    it('searches the canonical repository name (repositories can be renamed)', async () => {
      await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);
      expect(rest.searchIssueCount).toHaveBeenCalledTimes(5);
      for (const call of rest.searchIssueCount.mock.calls) {
        expect(call[0]).toBe('new-owner/renamed');
      }
    });

    it('counts commits since the start of the recent window', async () => {
      await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);
      expect(rest.countCommitsSince).toHaveBeenCalledWith(new Date('2022-12-11T00:00:00Z'));
    });

    it('falls back to sampled lists when any search fails (e.g. search rate limit)', async () => {
      const { GitHubApiError } = await import('@/utils/github-api');
      rest.searchIssueCount.mockImplementation(async (_name: string, q: string) => {
        if (q === 'is:pr is:merged') throw new GitHubApiError(403, 'rate limit', true);
        return counts[q];
      });

      const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

      expect(result.metricsExact).toBe(false);
      expect(rest.getIssues).toHaveBeenCalled();
      expect(rest.getPullRequests).toHaveBeenCalled();
    });
  });

  it('marks GraphQL metrics as exact', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ data: { repository: graphqlRepository } }));
    const result = await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).analyze(NOW);
    expect(result.metricsExact).toBe(true);
  });

  it('records the inactivity adjustment for archived repositories', async () => {
    rest.getRepositoryData.mockResolvedValue({ ...defaultRestRepo(), archived: true });
    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.inactivityFactor).toBe(0.5);
    expect(result.scoreInputs?.archived).toBe(true);
  });

  it('measures activity from the latest commit, not from pushes to other branches', async () => {
    // request/request: pushed 836 days ago, but the default branch was last changed 2481 days ago
    rest.getRepositoryData.mockResolvedValue({
      ...defaultRestRepo(),
      pushed_at: '2023-01-08T00:00:00Z',
    });
    rest.getLatestCommitDate.mockResolvedValue('2020-01-01T00:00:00Z');

    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.metrics.daysSinceLastUpdate).toBe(1105);
    expect(result.inactivityFactor).toBe(0.5);
  });

  it('falls back to the push date when the latest commit date is unknown', async () => {
    rest.getRepositoryData.mockResolvedValue({
      ...defaultRestRepo(),
      pushed_at: '2023-01-08T00:00:00Z',
    });
    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);
    expect(result.metrics.daysSinceLastUpdate).toBe(2);
  });

  it('does not score maintenance for projects that take contributions outside GitHub', async () => {
    // gcc-mirror/gcc, git/git: issues disabled, pull requests closed without merging
    rest.getRepositoryData.mockResolvedValue({ ...defaultRestRepo(), has_issues: false });
    rest.getPullRequests.mockResolvedValue([
      ...Array.from({ length: 60 }, () => ({ merged_at: null, state: 'closed' })),
      { merged_at: '2022-01-01T00:00:00Z', state: 'closed' },
    ]);

    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.metrics.prMergeRate).toBe('N/A');
    expect(result.categories.find(c => c.name === 'Maintenance')?.score).toBe('N/A');
    expect(result.recommendations.some(r => /outside GitHub/.test(r))).toBe(true);
  });

  it('does not score the community when the contributors list fails', async () => {
    const { GitHubApiError } = await import('@/utils/github-api');
    rest.getContributors.mockRejectedValue(new GitHubApiError(500, 'Internal Server Error'));

    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);

    expect(result.categories.find(c => c.name === 'Community')?.score).toBe('N/A');
    expect(result.recommendations.some(r => /Single contributor/.test(r))).toBe(false);
  });

  it('keeps a low merge rate when the project uses GitHub issues', async () => {
    rest.getRepositoryData.mockResolvedValue({ ...defaultRestRepo(), has_issues: true });
    rest.getPullRequests.mockResolvedValue(
      Array.from({ length: 10 }, () => ({ merged_at: null, state: 'closed' }))
    );
    const result = await new RepositoryAnalyzer('o', 'r', null, vi.fn()).analyze(NOW);
    expect(result.metrics.prMergeRate).toBe('0.00%');
  });

  it('uses REST only, without calling GraphQL, when there is no token', async () => {
    const fetchFn = vi.fn();
    const result = await new RepositoryAnalyzer('o', 'r', null, fetchFn).analyze(NOW);

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.metricsSource).toBe('rest');
  });

  describe('forks', () => {
    const forkRepository = {
      ...graphqlRepository,
      defaultBranchRef: { name: 'main', target: { history: { totalCount: 150 } } },
      isFork: true,
      parent: {
        defaultBranchRef: { name: 'master' },
        homepageUrl: 'https://upstream.dev',
        nameWithOwner: 'up/stream',
      },
    };
    const forkDetails = {
      data: {
        fork: {
          codeOfConduct: null,
          contributingGuidelines: { url: 'x' },
          issueTemplates: [],
          pullRequestTemplates: [],
        },
        parent: {
          ref: {
            compare: { aheadBy: 12, behindBy: 3 },
          },
        },
      },
    };

    it("reads the fork's divergence and contributor files, and its own contributors", async () => {
      rest.getContributors
        .mockResolvedValueOnce([
          { contributions: 50, id: 1, login: 'upstream' },
          { contributions: 9, id: 2, login: 'me' },
        ])
        .mockResolvedValueOnce([{ contributions: 50, id: 1, login: 'upstream' }]);
      const fetchFn = vi
        .fn()
        .mockResolvedValueOnce(json({ data: { repository: forkRepository } }))
        .mockResolvedValueOnce(json(forkDetails));

      const snapshot = await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).fetchSnapshot(
        NOW
      );

      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(rest.compareWith).not.toHaveBeenCalled();
      expect(snapshot.repo.parent).toEqual({
        defaultBranch: 'master',
        fullName: 'up/stream',
        homepage: 'https://upstream.dev',
      });
      expect(rest.getContributors).toHaveBeenCalledTimes(2);
      expect(snapshot.forkOf).toEqual({
        aheadBy: 12,
        behindBy: 3,
        contributors: [{ contributions: 9, id: 2, login: 'me' }],
        parent: 'up/stream',
      });
      expect(snapshot.community?.contributing).toBe(true);
    });

    it('compares through REST when GraphQL cannot compare the branches', async () => {
      const fetchFn = vi
        .fn()
        .mockResolvedValueOnce(json({ data: { repository: forkRepository } }))
        .mockResolvedValueOnce(
          json({ data: { fork: forkDetails.data.fork, parent: { ref: null } } })
        );
      rest.compareWith.mockResolvedValue({ aheadBy: 12, behindBy: 3 });

      const snapshot = await new RepositoryAnalyzer('o', 'r', 'ghp_token', fetchFn).fetchSnapshot(
        NOW
      );

      expect(rest.compareWith).toHaveBeenCalledWith('up/stream', 'master', 'main');
      expect(snapshot.forkOf).toMatchObject({ aheadBy: 12, behindBy: 3, parent: 'up/stream' });
      expect(snapshot.missingData).not.toContain('fork comparison');
    });
  });
});
