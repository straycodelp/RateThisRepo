import { describe, expect, it } from 'vitest';

import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';
import { sameSite, withForkOwnData } from '@/utils/fork-own-data';

const fork = (overrides: Partial<RepositorySnapshot> = {}, homepage = 'https://fork.dev') =>
  ({
    contributors: [{ contributions: 500, id: 1, login: 'upstream' }],
    forkOf: {
      aheadBy: 10,
      behindBy: 0,
      contributors: [{ contributions: 10, id: 2, login: 'me' }],
      parent: 'up/stream',
    },
    missingData: [],
    repo: {
      fork: true,
      hasWebsite: true,
      homepage,
      parent: { defaultBranch: 'main', fullName: 'up/stream', homepage: 'https://upstream.dev/' },
    },
    ...overrides,
  }) as unknown as RepositorySnapshot;

describe('withForkOwnData', () => {
  it('scores a fork with commits of its own on its own contributors', () => {
    const result = withForkOwnData(fork());
    expect(result.contributors).toEqual([{ contributions: 10, id: 2, login: 'me' }]);
    expect(result.forkContributors).toBe('own');
  });

  it('leaves the community unmeasured when its own contributors are unknown', () => {
    const s = fork({
      forkOf: { aheadBy: 10, behindBy: 0, contributors: null, parent: 'up/stream' },
    });
    const result = withForkOwnData(s);
    expect(result.contributors).toEqual([]);
    expect(result.forkContributors).toBe('unknown');
  });

  it("leaves the community unmeasured when the original's rewritten history hides the fork's commits", () => {
    const s = fork({
      forkOf: {
        aheadBy: 1181,
        behindBy: 7043,
        contributors: [{ contributions: 25, id: 2, login: 'me' }],
        parent: 'up/stream',
      },
    });
    expect(withForkOwnData(s).forkContributors).toBe('unknown');
  });

  it("does not count the original's homepage as the fork's documentation site", () => {
    const result = withForkOwnData(fork({}, 'http://UPSTREAM.dev'));
    expect(result.repo.homepage).toBe('');
    expect(result.repo.hasWebsite).toBe(false);
    expect(withForkOwnData(fork()).repo.homepage).toBe('https://fork.dev');
  });

  it('leaves repositories, copies and older snapshots as they are', () => {
    const repository = { ...fork(), forkOf: undefined } as RepositorySnapshot;
    expect(withForkOwnData(repository)).toBe(repository);
    const copy = fork({
      forkOf: { aheadBy: 0, behindBy: 0, contributors: null, parent: 'up/stream' },
    });
    expect(withForkOwnData(copy)).toBe(copy);
    const older = fork({ forkOf: { aheadBy: 10, behindBy: 0, parent: 'up/stream' } }, '');
    expect(withForkOwnData(older).contributors).toEqual(older.contributors);
  });
});

describe('sameSite', () => {
  it('ignores the scheme, www, case and a trailing slash', () => {
    expect(sameSite('http://www.Lodash.com/', 'https://lodash.com')).toBe(true);
    expect(sameSite('https://lodash.com/docs', 'https://lodash.com')).toBe(false);
    expect(sameSite('', '')).toBe(false);
    expect(sameSite(null, 'https://a.dev')).toBe(false);
  });
});
