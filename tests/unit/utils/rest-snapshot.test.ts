import { RepositoryData } from '@/interfaces/repository.interface';
import { RestRawData, snapshotFromRest } from '@/utils/rest-snapshot';
import { describe, expect, it } from 'vitest';

const NOW = new Date('2023-01-10T00:00:00Z');

const repoData = (overrides: Partial<RepositoryData> = {}): RepositoryData =>
  ({
    archived: false,
    created_at: '2020-01-01T00:00:00Z',
    description: 'desc',
    fork: false,
    forks_count: 20,
    has_pages: false,
    has_wiki: true,
    homepage: '',
    license: { name: 'MIT' },
    open_issues_count: 5,
    pushed_at: '2023-01-01T00:00:00Z',
    stargazers_count: 100,
    subscribers_count: 15,
    updated_at: '2023-01-09T00:00:00Z',
    watchers_count: 100,
    ...overrides,
  }) as RepositoryData;

const raw = (overrides: Partial<RestRawData> = {}): RestRawData =>
  ({
    commits: [
      { commit: { author: { date: '2023-01-05T00:00:00Z' } } },
      { commit: { author: { date: '2022-10-01T00:00:00Z' } } },
    ],
    contributors: [{ contributions: 3, id: 1, login: 'a' }],
    issues: [
      { state: 'open' },
      { state: 'closed' },
      { state: 'closed' },
      { pull_request: {}, state: 'open' },
    ],
    languages: { TypeScript: 10 },
    pullRequests: [
      { merged_at: null, state: 'open' },
      { merged_at: '2022-01-01T00:00:00Z', state: 'closed' },
      { merged_at: null, state: 'closed' },
    ],
    readme: { name: 'README.md', path: 'README.md', size: 1200 },
    releases: [
      { published_at: '2022-12-01T00:00:00Z' },
      { published_at: null },
      { published_at: '2022-11-01T00:00:00Z' },
    ],
    repoData: repoData(),
    ...overrides,
  }) as unknown as RestRawData;

describe('snapshotFromRest', () => {
  it('marks the snapshot as sampled REST data', () => {
    const snapshot = snapshotFromRest(raw(), NOW);
    expect(snapshot.source).toBe('rest');
    expect(snapshot.issues.exact).toBe(false);
    expect(snapshot.pullRequests.exact).toBe(false);
  });

  it('maps repository fields', () => {
    const { repo } = snapshotFromRest(raw(), NOW);
    expect(repo).toEqual({
      archived: false,
      createdAt: '2020-01-01T00:00:00Z',
      description: 'desc',
      fork: false,
      forks: 20,
      hasWebsite: false,
      hasWiki: true,
      licenseName: 'MIT',
      pushedAt: '2023-01-01T00:00:00Z',
      stars: 100,
      watchers: 15,
    });
  });

  it('falls back to updated_at when pushed_at is missing', () => {
    const snapshot = snapshotFromRest(
      raw({ repoData: repoData({ pushed_at: '' }) } as Partial<RestRawData>),
      NOW
    );
    expect(snapshot.repo.pushedAt).toBe('2023-01-09T00:00:00Z');
  });

  it('detects a website from GitHub Pages or the homepage', () => {
    const pages = snapshotFromRest(raw({ repoData: repoData({ has_pages: true }) }), NOW);
    const homepage = snapshotFromRest(
      raw({ repoData: repoData({ homepage: 'https://x.dev' }) }),
      NOW
    );
    expect(pages.repo.hasWebsite).toBe(true);
    expect(homepage.repo.hasWebsite).toBe(true);
  });

  it('computes issue figures without pull requests', () => {
    const { issues } = snapshotFromRest(raw(), NOW);
    // open_issues_count (5) minus the 1 open PR in the sample
    expect(issues.open).toBe(4);
    expect(issues.closed).toBe(2);
    expect(issues.resolutionRate).toBe('66.67');
  });

  it('computes pull request figures', () => {
    const { pullRequests } = snapshotFromRest(raw(), NOW);
    expect(pullRequests).toEqual({ closed: 2, exact: false, mergeRate: '50.00', open: 1 });
  });

  it('counts recent commits and published releases', () => {
    const snapshot = snapshotFromRest(raw(), NOW);
    expect(snapshot.recentCommits).toBe(1);
    expect(snapshot.releases).toEqual({
      publishedDates: ['2022-12-01T00:00:00Z', '2022-11-01T00:00:00Z'],
      total: 3,
    });
  });

  it('keeps README size and handles a missing README', () => {
    expect(snapshotFromRest(raw(), NOW).readme).toEqual({ size: 1200 });
    expect(snapshotFromRest(raw({ readme: null }), NOW).readme).toBeNull();
  });
});
