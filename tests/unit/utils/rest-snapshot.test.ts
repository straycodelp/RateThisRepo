import { describe, expect, it } from 'vitest';

import { type RepositoryData } from '@/interfaces/repository.interface';
import { type RestRawData, snapshotFromRest } from '@/utils/rest-snapshot';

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
    contributors: [{ contributions: 3, id: 1, login: 'a' }],
    issues: [
      { state: 'open' },
      { state: 'closed' },
      { state: 'closed' },
      { pull_request: {}, state: 'open' },
    ],
    languages: { TypeScript: 10 },
    latestCommitDate: '2022-12-30T00:00:00Z',
    pullRequests: [
      { merged_at: null, state: 'open' },
      { merged_at: '2022-01-01T00:00:00Z', state: 'closed' },
      { merged_at: null, state: 'closed' },
    ],
    readme: { size: 1200, words: 180 },
    recentCommitCount: 1,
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
    const snapshot = snapshotFromRest(raw());
    expect(snapshot.source).toBe('rest');
    expect(snapshot.issues.exact).toBe(false);
    expect(snapshot.pullRequests.exact).toBe(false);
  });

  it('maps repository fields', () => {
    const { repo } = snapshotFromRest(raw());
    expect(repo).toEqual({
      archived: false,
      createdAt: '2020-01-01T00:00:00Z',
      description: 'desc',
      fork: false,
      forks: 20,
      hasIssues: true,
      hasWebsite: false,
      hasWiki: true,
      homepage: '',
      lastCommitAt: '2022-12-30T00:00:00Z',
      licenseName: 'MIT',
      pushedAt: '2023-01-01T00:00:00Z',
      stars: 100,
      watchers: 15,
    });
  });

  it('falls back to updated_at when pushed_at is missing', () => {
    const snapshot = snapshotFromRest(
      raw({ repoData: repoData({ pushed_at: '' }) } as Partial<RestRawData>)
    );
    expect(snapshot.repo.pushedAt).toBe('2023-01-09T00:00:00Z');
  });

  it('detects a website from the homepage only, like the GraphQL path', () => {
    const pages = snapshotFromRest(raw({ repoData: repoData({ has_pages: true }) }));
    const homepage = snapshotFromRest(raw({ repoData: repoData({ homepage: 'https://x.dev' }) }));
    expect(pages.repo.hasWebsite).toBe(false);
    expect(homepage.repo.hasWebsite).toBe(true);
  });

  it('counts watchers as subscribers, never as stars', () => {
    const none = snapshotFromRest(
      raw({ repoData: repoData({ subscribers_count: 0, watchers_count: 100 }) })
    );
    expect(none.repo.watchers).toBe(0);
  });

  it('computes issue figures without pull requests', () => {
    const { issues } = snapshotFromRest(raw());
    // open_issues_count (5) minus the 1 open PR in the sample
    expect(issues.open).toBe(4);
    expect(issues.closed).toBe(2);
    expect(issues.resolutionRate).toBe('66.67');
  });

  it('computes pull request figures', () => {
    const { pullRequests } = snapshotFromRest(raw());
    expect(pullRequests).toEqual({ closed: 2, exact: false, mergeRate: '50.00', open: 1 });
  });

  it('counts recent commits and published releases', () => {
    const snapshot = snapshotFromRest(raw());
    expect(snapshot.recentCommits).toBe(1);
    expect(snapshot.releases).toEqual({
      publishedDates: ['2022-12-01T00:00:00Z', '2022-11-01T00:00:00Z'],
      total: 3,
    });
  });

  describe('with exact counts (Search API and Link header)', () => {
    const exact = raw({
      exactCounts: {
        closedIssues: 13983,
        closedPRs: 20086,
        mergedPRs: 13207,
        openIssues: 878,
        openPRs: 741,
      },
      issues: [],
      pullRequests: [],
      recentCommitCount: 68,
      // open_issues_count can be stale (e.g. issues disabled): it must be ignored
      repoData: repoData({ open_issues_count: 3 }),
    });

    it('uses exact issue totals, not the unreliable open_issues_count', () => {
      expect(snapshotFromRest(exact).issues).toEqual({
        closed: 13983,
        exact: true,
        open: 878,
        resolutionRate: '94.09',
      });
    });

    it('uses exact pull request totals', () => {
      expect(snapshotFromRest(exact).pullRequests).toEqual({
        closed: 20086,
        exact: true,
        mergeRate: '65.75',
        open: 741,
      });
    });

    it('uses the exact recent commit count', () => {
      expect(snapshotFromRest(exact).recentCommits).toBe(68);
    });

    it('can mix an exact commit count with sampled issue figures', () => {
      const mixed = snapshotFromRest(raw({ recentCommitCount: 7 }));
      expect(mixed.recentCommits).toBe(7);
      expect(mixed.issues.exact).toBe(false);
    });
  });

  it('maps the latest commit date and whether issues are enabled', () => {
    const snapshot = snapshotFromRest(raw({ repoData: repoData({ has_issues: false }) }));
    expect(snapshot.repo.lastCommitAt).toBe('2022-12-30T00:00:00Z');
    expect(snapshot.repo.hasIssues).toBe(false);
  });

  it('keeps README size and handles a missing README', () => {
    expect(snapshotFromRest(raw()).readme).toEqual({ size: 1200, words: 180 });
    expect(snapshotFromRest(raw({ readme: null })).readme).toBeNull();
  });
});
