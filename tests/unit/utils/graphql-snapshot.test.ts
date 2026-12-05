import { describe, expect, it, vi } from 'vitest';

import { GitHubApiError } from '@/utils/github-api';
import {
  fetchGraphqlRepository,
  type GraphqlRepository,
  GraphqlResponseError,
  REPOSITORY_QUERY,
  snapshotFromGraphql,
} from '@/utils/graphql-snapshot';

const repository = (overrides: Partial<GraphqlRepository> = {}): GraphqlRepository => ({
  closedIssues: { totalCount: 600 },
  closedPRs: { totalCount: 50 },
  createdAt: '2020-01-01T00:00:00Z',
  defaultBranchRef: {
    target: { committedDate: '2023-01-05T00:00:00Z', history: { totalCount: 230 } },
  },
  description: 'desc',
  forkCount: 1500,
  hasIssuesEnabled: true,
  hasWikiEnabled: false,
  homepageUrl: 'https://example.dev',
  isArchived: false,
  isFork: false,
  languages: {
    edges: [
      { node: { name: 'TypeScript' }, size: 9000 },
      { node: { name: 'CSS' }, size: 1000 },
    ],
  },
  licenseInfo: { name: 'MIT License' },
  mergedPRs: { totalCount: 450 },
  openIssues: { totalCount: 400 },
  openPRs: { totalCount: 25 },
  pushedAt: '2023-01-09T00:00:00Z',
  releases: {
    nodes: [
      { isDraft: false, publishedAt: '2022-12-01T00:00:00Z' },
      { isDraft: true, publishedAt: null },
      { isDraft: false, publishedAt: '2022-11-01T00:00:00Z' },
    ],
    totalCount: 140,
  },
  stargazerCount: 42000,
  watchers: { totalCount: 900 },
  ...overrides,
});

const extras = {
  contributors: [{ contributions: 10, id: 1, login: 'a' }],
  readme: { size: 3000 },
};

describe('snapshotFromGraphql', () => {
  it('marks the snapshot as exact GraphQL data', () => {
    const snapshot = snapshotFromGraphql(repository(), extras);
    expect(snapshot.source).toBe('graphql');
    expect(snapshot.issues.exact).toBe(true);
    expect(snapshot.pullRequests.exact).toBe(true);
  });

  it('uses repository-wide issue totals', () => {
    expect(snapshotFromGraphql(repository(), extras).issues).toEqual({
      closed: 600,
      exact: true,
      open: 400,
      resolutionRate: '60.00',
    });
  });

  it('counts merged pull requests as closed and computes the merge rate', () => {
    expect(snapshotFromGraphql(repository(), extras).pullRequests).toEqual({
      closed: 500,
      exact: true,
      mergeRate: '90.00',
      open: 25,
    });
  });

  it('reports N/A rates when there is nothing to measure', () => {
    const empty = repository({
      closedIssues: { totalCount: 0 },
      closedPRs: { totalCount: 0 },
      mergedPRs: { totalCount: 0 },
      openIssues: { totalCount: 0 },
    });
    const snapshot = snapshotFromGraphql(empty, extras);
    expect(snapshot.issues.resolutionRate).toBe('N/A');
    expect(snapshot.pullRequests.mergeRate).toBe('N/A');
  });

  it('maps repository fields', () => {
    expect(snapshotFromGraphql(repository(), extras).repo).toEqual({
      archived: false,
      createdAt: '2020-01-01T00:00:00Z',
      description: 'desc',
      fork: false,
      forks: 1500,
      hasIssues: true,
      hasWebsite: true,
      hasWiki: false,
      homepage: 'https://example.dev',
      lastCommitAt: '2023-01-05T00:00:00Z',
      licenseName: 'MIT License',
      pushedAt: '2023-01-09T00:00:00Z',
      stars: 42000,
      watchers: 900,
    });
  });

  it('maps the latest commit date and whether issues are enabled', () => {
    const snapshot = snapshotFromGraphql(repository({ hasIssuesEnabled: false }), extras);
    expect(snapshot.repo.lastCommitAt).toBe('2023-01-05T00:00:00Z');
    expect(snapshot.repo.hasIssues).toBe(false);
  });

  it('maps releases, languages, commits and extras', () => {
    const snapshot = snapshotFromGraphql(repository(), extras);
    expect(snapshot.releases).toEqual({
      publishedDates: ['2022-12-01T00:00:00Z', '2022-11-01T00:00:00Z'],
      total: 140,
    });
    expect(snapshot.languages).toEqual({ CSS: 1000, TypeScript: 9000 });
    expect(snapshot.recentCommits).toBe(230);
    expect(snapshot.contributors).toBe(extras.contributors);
    expect(snapshot.readme).toEqual({ size: 3000 });
  });

  it('uses the creation date when an empty repository was never pushed', () => {
    const snapshot = snapshotFromGraphql(repository({ pushedAt: null }), extras);
    expect(snapshot.repo.pushedAt).toBe('2020-01-01T00:00:00Z');
  });

  it('handles empty repositories without a default branch', () => {
    const snapshot = snapshotFromGraphql(
      repository({ defaultBranchRef: null, homepageUrl: null, licenseInfo: null }),
      { contributors: [], readme: null }
    );
    expect(snapshot.recentCommits).toBe(0);
    expect(snapshot.repo.hasWebsite).toBe(false);
    expect(snapshot.repo.licenseName).toBeNull();
  });
});

describe('fetchGraphqlRepository', () => {
  const since = new Date('2022-12-10T00:00:00Z');
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { headers, status });

  it('posts the query with variables and the bearer token', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ data: { repository: repository() } }));

    const result = await fetchGraphqlRepository('owner', 'repo', 'tok', since, fetchFn);

    expect(result.stargazerCount).toBe(42000);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('https://api.github.com/graphql');
    expect(init.method).toBe('POST');
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({
      query: REPOSITORY_QUERY,
      variables: { name: 'repo', owner: 'owner', since: '2022-12-10T00:00:00.000Z' },
    });
  });

  it('turns NOT_FOUND into a 404 GitHubApiError', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(
        json({ data: { repository: null }, errors: [{ message: 'nope', type: 'NOT_FOUND' }] })
      );
    const error = await fetchGraphqlRepository('o', 'r', 't', since, fetchFn).catch(e => e);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.status).toBe(404);
  });

  it('reports HTTP errors such as an invalid token', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ message: 'Bad credentials' }, 401));
    const error = await fetchGraphqlRepository('o', 'r', 't', since, fetchFn).catch(e => e);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.status).toBe(401);
  });

  it('raises a GraphqlResponseError for other GraphQL errors or unexpected shapes', async () => {
    const withErrors = vi
      .fn()
      .mockResolvedValue(json({ errors: [{ message: 'Field x does not exist' }] }));
    await expect(fetchGraphqlRepository('o', 'r', 't', since, withErrors)).rejects.toBeInstanceOf(
      GraphqlResponseError
    );

    const malformed = vi.fn().mockResolvedValue(json({ data: { repository: { name: 1 } } }));
    await expect(fetchGraphqlRepository('o', 'r', 't', since, malformed)).rejects.toBeInstanceOf(
      GraphqlResponseError
    );
  });
});
