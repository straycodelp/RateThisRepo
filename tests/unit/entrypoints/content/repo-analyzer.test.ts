import { AnalysisResult } from '@/interfaces/analysis.interface';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  analyze: vi.fn(),
  cacheAnalysis: vi.fn(),
  constructorArgs: [] as unknown[][],
  getCachedAnalysis: vi.fn(),
  getGithubToken: vi.fn(),
  handleError: vi.fn(),
}));

vi.mock('@/services/StorageService', () => ({
  StorageService: {
    cacheAnalysis: mocks.cacheAnalysis,
    getCachedAnalysis: mocks.getCachedAnalysis,
    getGithubToken: mocks.getGithubToken,
  },
}));

vi.mock('@/services/MessageService', () => ({
  MessageService: { getInstance: () => ({ sendAnalysisComplete: vi.fn() }) },
}));

vi.mock('@/utils/repository-analyzer', () => ({
  RepositoryAnalyzer: class {
    constructor(...args: unknown[]) {
      mocks.constructorArgs.push(args);
    }
    analyze() {
      return mocks.analyze();
    }
  },
}));

vi.mock('@/entrypoints/content/error-handler', () => ({
  errorHandler: { handleError: mocks.handleError },
}));

const fresh = { repoName: 'owner/repo', score: '70.00' } as unknown as AnalysisResult;
const cached = { ...fresh, analyzedAt: '2025-01-01T00:00:00.000Z', score: '60.00' };

describe('RepoAnalyzer (content script)', () => {
  let repoAnalyzer: typeof import('@/entrypoints/content/repo-analyzer').repoAnalyzer;

  beforeEach(async () => {
    vi.stubGlobal('window', { location: { href: 'https://github.com/owner/repo/issues' } });
    mocks.constructorArgs.length = 0;
    mocks.analyze.mockResolvedValue(fresh);
    mocks.cacheAnalysis.mockResolvedValue(undefined);
    mocks.getCachedAnalysis.mockResolvedValue(null);
    mocks.getGithubToken.mockResolvedValue(null);
    ({ repoAnalyzer } = await import('@/entrypoints/content/repo-analyzer'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a fresh cached analysis without calling the API', async () => {
    mocks.getCachedAnalysis.mockResolvedValue(cached);

    const result = await repoAnalyzer.analyzeRepository();

    expect(result).toEqual(cached);
    expect(mocks.getCachedAnalysis).toHaveBeenCalledWith('owner/repo');
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it('analyzes and caches the result on a cache miss', async () => {
    const result = await repoAnalyzer.analyzeRepository();

    expect(mocks.analyze).toHaveBeenCalledTimes(1);
    expect(result?.score).toBe('70.00');
    expect(result?.analyzedAt).toEqual(expect.any(String));
    expect(mocks.cacheAnalysis).toHaveBeenCalledWith(result);
  });

  it('bypasses the cache when forceRefresh is set', async () => {
    mocks.getCachedAnalysis.mockResolvedValue(cached);

    const result = await repoAnalyzer.analyzeRepository({ forceRefresh: true });

    expect(mocks.getCachedAnalysis).not.toHaveBeenCalled();
    expect(result?.score).toBe('70.00');
  });

  it('passes the saved token to the analyzer', async () => {
    mocks.getGithubToken.mockResolvedValue('ghp_saved');

    await repoAnalyzer.analyzeRepository();

    expect(mocks.constructorArgs[0]).toEqual(['owner', 'repo', 'ghp_saved']);
  });

  it('still returns the analysis when caching fails', async () => {
    mocks.cacheAnalysis.mockRejectedValue(new Error('quota exceeded'));

    const result = await repoAnalyzer.analyzeRepository();

    expect(result?.score).toBe('70.00');
    expect(mocks.handleError).not.toHaveBeenCalled();
  });

  it('reports errors and returns null when the analysis fails', async () => {
    mocks.analyze.mockRejectedValue(new Error('rate limited'));

    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    expect(mocks.handleError).toHaveBeenCalledWith(expect.any(Error), 'analysis');
  });

  it('does nothing outside repository pages', async () => {
    vi.stubGlobal('window', { location: { href: 'https://github.com/settings/profile' } });

    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    expect(mocks.analyze).not.toHaveBeenCalled();
  });
});
