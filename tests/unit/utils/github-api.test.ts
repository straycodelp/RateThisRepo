import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GitHubAPI, GitHubApiError } from '@/utils/github-api';

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { headers, status });

describe('GitHubAPI', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests the repository endpoint', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ name: 'repo' }));
    await new GitHubAPI('owner', 'repo').getRepositoryData();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/repos/owner/repo');
  });

  it('sends the token as a Bearer authorization header', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await new GitHubAPI('owner', 'repo', 'secret').getRepositoryData();
    const headers = fetchMock.mock.calls[0]?.[1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer secret');
  });

  it('throws a GitHubApiError with a rate-limit message', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600;
    fetchMock.mockResolvedValue(
      jsonResponse({}, 403, {
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(reset),
      })
    );

    const error = await new GitHubAPI('o', 'r').getRepositoryData().catch(e => e);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.status).toBe(403);
    expect(error.message).toMatch(/rate limit exceeded.*10 minutes/i);
  });

  it('suggests adding a token when rate limited without one', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 403, { 'X-RateLimit-Remaining': '0' }));
    const error = await new GitHubAPI('o', 'r').getRepositoryData().catch(e => e);
    expect(error.message).toMatch(/add a GitHub token/i);
  });

  it('does not suggest a token when one is already in use', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 403, { 'X-RateLimit-Remaining': '0' }));
    const error = await new GitHubAPI('o', 'r', 'tok').getRepositoryData().catch(e => e);
    expect(error.message).not.toMatch(/add a GitHub token/i);
  });

  it('explains an invalid token on 401', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 401));
    const error = await new GitHubAPI('o', 'r', 'bad').getRepositoryData().catch(e => e);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.status).toBe(401);
    expect(error.message).toMatch(/token is invalid or expired/i);
  });

  it('exposes the status code for generic errors', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    const error = await new GitHubAPI('o', 'r').getLanguages().catch(e => e);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.status).toBe(500);
  });

  it('flags rate-limit errors so callers can tell them apart from other 403s', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 403, { 'X-RateLimit-Remaining': '0' }));
    const error = await new GitHubAPI('o', 'r').getRepositoryData().catch(e => e);
    expect(error.isRateLimit).toBe(true);
  });

  it('suggests a token when a repository is not found without one', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404));
    const error = await new GitHubAPI('o', 'r').getRepositoryData().catch(e => e);
    expect(error.message).toMatch(/private.*token/i);

    fetchMock.mockResolvedValue(jsonResponse({}, 404));
    const withToken = await new GitHubAPI('o', 'r', 'tok').getRepositoryData().catch(e => e);
    expect(withToken.message).not.toMatch(/token/i);
  });

  describe('empty and very large repositories', () => {
    it('returns no contributors for an empty repository (204)', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
      await expect(new GitHubAPI('o', 'r').getContributors()).resolves.toEqual([]);
    });

    it('returns null when GitHub refuses to list contributors of a huge repository', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ message: 'The history or contributor list is too large' }, 403, {
          'X-RateLimit-Remaining': '4000',
        })
      );
      await expect(new GitHubAPI('o', 'r').getContributors()).resolves.toBeNull();
    });

    it('treats other 403s on contributors as failures, not as a huge repository', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ message: 'Resource protected by organization SAML enforcement' }, 403, {
          'X-RateLimit-Remaining': '4000',
        })
      );
      await expect(new GitHubAPI('o', 'r').getContributors()).rejects.toMatchObject({
        isRateLimit: false,
        status: 403,
      });
    });

    it('reports a secondary rate limit (Retry-After) as rate limiting', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ message: 'You have exceeded a secondary rate limit' }, 403, {
          'Retry-After': '90',
          'X-RateLimit-Remaining': '4000',
        })
      );
      const error = await new GitHubAPI('o', 'r').getContributors().catch((e: unknown) => e);
      expect(error).toMatchObject({ isRateLimit: true });
      expect((error as GitHubApiError).message).toMatch(/Try again in about 2 minutes/);
    });

    it('still reports rate limiting on contributors', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 403, { 'X-RateLimit-Remaining': '0' }));
      await expect(new GitHubAPI('o', 'r').getContributors()).rejects.toMatchObject({
        isRateLimit: true,
      });
    });
  });

  describe('countCommitsSince', () => {
    const since = new Date('2026-10-29T00:00:00Z');

    it('counts commits from the Link header with one item per page', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse([{}], 200, {
          Link: '<https://api.github.com/repositories/1/commits?per_page=1&page=68>; rel="last"',
        })
      );

      await expect(new GitHubAPI('o', 'r').countCommitsSince(since)).resolves.toBe(68);
      const url = new URL(fetchMock.mock.calls[0]?.[0]);
      expect(url.pathname).toBe('/repos/o/r/commits');
      expect(url.searchParams.get('since')).toBe('2026-10-29T00:00:00.000Z');
      expect(url.searchParams.get('per_page')).toBe('1');
    });

    it('counts the single page when there is no Link header', async () => {
      fetchMock.mockResolvedValue(jsonResponse([{}]));
      await expect(new GitHubAPI('o', 'r').countCommitsSince(since)).resolves.toBe(1);
    });

    it('returns 0 for an empty repository (409)', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 409));
      await expect(new GitHubAPI('o', 'r').countCommitsSince(since)).resolves.toBe(0);
    });
  });

  describe('getLatestCommitDate', () => {
    it('returns the date of the latest commit on the default branch', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse([{ commit: { committer: { date: '2020-01-02T00:00:00Z' } } }])
      );
      await expect(new GitHubAPI('o', 'r').getLatestCommitDate()).resolves.toBe(
        '2020-01-02T00:00:00Z'
      );
      const url = new URL(fetchMock.mock.calls[0]?.[0]);
      expect(url.pathname).toBe('/repos/o/r/commits');
      expect(url.searchParams.get('per_page')).toBe('1');
    });

    it('returns null for an empty repository', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 409));
      await expect(new GitHubAPI('o', 'r').getLatestCommitDate()).resolves.toBeNull();
    });
  });

  describe('compareWith', () => {
    it("compares the original's branch with this fork's branch", async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ahead_by: 3, behind_by: 7, commits: [] }));
      await expect(
        new GitHubAPI('fork-owner', 'repo').compareWith('orig/repo', 'main', 'feature/x')
      ).resolves.toEqual({ aheadBy: 3, behindBy: 7 });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://api.github.com/repos/orig/repo/compare/main...fork-owner:feature%2Fx?per_page=1'
      );
    });

    it('rejects an unexpected response', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ status: 'diverged' }));
      await expect(new GitHubAPI('o', 'r').compareWith('a/b', 'main', 'main')).rejects.toThrow(
        'Unexpected compare response'
      );
    });
  });

  describe('searchIssueCount', () => {
    it('returns the exact total of a search', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ incomplete_results: false, total_count: 13983 }));

      const count = await new GitHubAPI('o', 'r').searchIssueCount(
        'react/react',
        'is:issue is:closed'
      );

      expect(count).toBe(13983);
      const url = new URL(fetchMock.mock.calls[0]?.[0]);
      expect(url.pathname).toBe('/search/issues');
      expect(url.searchParams.get('q')).toBe('repo:react/react is:issue is:closed');
      expect(url.searchParams.get('per_page')).toBe('1');
    });

    it('rejects incomplete results, which may undercount', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ incomplete_results: true, total_count: 10 }));
      await expect(
        new GitHubAPI('o', 'r').searchIssueCount('o/r', 'is:issue')
      ).rejects.toBeInstanceOf(GitHubApiError);
    });

    it('reports the search rate limit', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 403, { 'X-RateLimit-Remaining': '0' }));
      await expect(
        new GitHubAPI('o', 'r').searchIssueCount('o/r', 'is:issue')
      ).rejects.toMatchObject({ isRateLimit: true });
    });
  });

  describe('getCommunityFiles', () => {
    it('reports the contributor documentation files', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          files: {
            code_of_conduct: { key: 'x' },
            contributing: { url: 'u' },
            issue_template: null,
          },
          health_percentage: 75,
        })
      );
      await expect(new GitHubAPI('o', 'r').getCommunityFiles()).resolves.toEqual({
        codeOfConduct: true,
        contributing: true,
        issueTemplate: false,
        pullRequestTemplate: false,
      });
    });

    it('is unknown (null) when the profile does not exist (404)', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ message: 'Not Found' }, 404));
      await expect(new GitHubAPI('o', 'r').getCommunityFiles()).resolves.toBeNull();
    });

    it('is unknown (null) when GitHub does not compute the profile, as for forks', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ files: {}, health_percentage: null }));
      await expect(new GitHubAPI('o', 'r').getCommunityFiles()).resolves.toBeNull();
    });
  });

  describe('getReadme', () => {
    it('reads the README as text: size in bytes and words of prose', async () => {
      fetchMock.mockResolvedValue(new Response('# Title\n\nA library for città.', { status: 200 }));
      const readme = await new GitHubAPI('o', 'r').getReadme();
      expect(readme).toEqual({ deprecated: false, size: 30, words: 4 });
      expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.github.com/repos/o/r/readme');
      const headers = fetchMock.mock.calls[0]?.[1].headers as Headers;
      expect(headers.get('Accept')).toBe('application/vnd.github.raw+json');
    });

    it('returns null when the repository has no README', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ message: 'Not Found' }, 404));
      await expect(new GitHubAPI('o', 'r').getReadme()).resolves.toBeNull();
    });

    it('rethrows other errors', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 500));
      await expect(new GitHubAPI('o', 'r').getReadme()).rejects.toBeInstanceOf(GitHubApiError);
    });
  });
});
