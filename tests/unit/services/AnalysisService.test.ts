import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { AnalysisService, parseRunAnalysisRequest } from '@/services/AnalysisService';
import { ACTIONS } from '@/utils/constants';

const NOW = new Date('2025-06-01T12:00:00Z');
const fresh = { repoName: 'owner/repo', score: '70.00' } as unknown as AnalysisResult;
const cached = { ...fresh, analyzedAt: '2025-06-01T10:00:00.000Z', score: '60.00' };

describe('parseRunAnalysisRequest', () => {
  it('accepts a well-formed request', () => {
    expect(
      parseRunAnalysisRequest({
        action: ACTIONS.RUN_ANALYSIS,
        forceRefresh: true,
        owner: 'facebook',
        repo: 'react',
      })
    ).toEqual({ forceRefresh: true, owner: 'facebook', repo: 'react' });
  });

  it('defaults forceRefresh to false', () => {
    expect(
      parseRunAnalysisRequest({ action: ACTIONS.RUN_ANALYSIS, owner: 'a', repo: 'b' })?.forceRefresh
    ).toBe(false);
  });

  it.each([
    null,
    'string',
    { action: ACTIONS.RUN_ANALYSIS },
    { action: ACTIONS.RUN_ANALYSIS, owner: 'a', repo: 1 },
    { action: ACTIONS.RUN_ANALYSIS, owner: '../etc', repo: 'b' },
    { action: ACTIONS.RUN_ANALYSIS, owner: 'settings', repo: 'profile' },
    { action: ACTIONS.RUN_ANALYSIS, owner: 'a', repo: 'b/../../x' },
    { action: ACTIONS.RUN_ANALYSIS, forceRefresh: 'yes', owner: 'a', repo: 'b' },
  ])('rejects %j', message => {
    expect(parseRunAnalysisRequest(message)).toBeNull();
  });
});

describe('AnalysisService', () => {
  const storage = {
    cacheAnalysis: vi.fn(),
    getCachedAnalysis: vi.fn(),
    getGithubToken: vi.fn(),
  };
  const analyze = vi.fn();
  const createAnalyzer = vi.fn(() => ({ analyze }));
  const hasTokenConsent = vi.fn();
  let service: AnalysisService;

  beforeEach(() => {
    vi.clearAllMocks();
    storage.cacheAnalysis.mockResolvedValue(undefined);
    storage.getCachedAnalysis.mockResolvedValue(null);
    storage.getGithubToken.mockResolvedValue(null);
    analyze.mockResolvedValue(fresh);
    hasTokenConsent.mockResolvedValue(true);
    service = new AnalysisService({ createAnalyzer, hasTokenConsent, now: () => NOW, storage });
  });

  const request = (forceRefresh = false) => ({ forceRefresh, owner: 'owner', repo: 'repo' });

  it('returns a fresh cached analysis without calling the API', async () => {
    storage.getCachedAnalysis.mockResolvedValue(cached);

    await expect(service.getAnalysis(request())).resolves.toEqual(cached);
    expect(storage.getCachedAnalysis).toHaveBeenCalledWith('owner/repo');
    expect(createAnalyzer).not.toHaveBeenCalled();
  });

  it('analyzes with the saved token, stamps the date and caches the result', async () => {
    storage.getGithubToken.mockResolvedValue('ghp_x');

    const result = await service.getAnalysis(request());

    expect(createAnalyzer).toHaveBeenCalledWith('owner', 'repo', 'ghp_x');
    expect(analyze).toHaveBeenCalledWith(NOW);
    expect(result).toEqual({ ...fresh, analyzedAt: NOW.toISOString() });
    expect(storage.cacheAnalysis).toHaveBeenCalledWith(result);
  });

  it('analyzes without the token when the user has not allowed sending it (Firefox)', async () => {
    storage.getGithubToken.mockResolvedValue('ghp_x');
    hasTokenConsent.mockResolvedValue(false);

    await service.getAnalysis(request());

    expect(createAnalyzer).toHaveBeenCalledWith('owner', 'repo', null);
  });

  it('bypasses the cache when forceRefresh is set', async () => {
    storage.getCachedAnalysis.mockResolvedValue(cached);
    const result = await service.getAnalysis(request(true));
    expect(storage.getCachedAnalysis).not.toHaveBeenCalled();
    expect(result.score).toBe('70.00');
  });

  it('shares a single analysis between concurrent requests for the same repository', async () => {
    let resolve!: (value: AnalysisResult) => void;
    analyze.mockReturnValue(new Promise(r => (resolve = r)));

    const first = service.getAnalysis(request());
    const second = service.getAnalysis({ ...request(), owner: 'OWNER' });
    await vi.waitFor(() => expect(analyze).toHaveBeenCalled());
    resolve(fresh);

    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(createAnalyzer).toHaveBeenCalledTimes(1);
  });

  it('runs again after a previous request finished', async () => {
    await service.getAnalysis(request(true));
    await service.getAnalysis(request(true));
    expect(createAnalyzer).toHaveBeenCalledTimes(2);
  });

  it('does not cache estimates, so the next request tries exact figures again', async () => {
    analyze.mockResolvedValue({ ...fresh, metricsExact: false });

    const result = await service.getAnalysis(request());

    expect(result.metricsExact).toBe(false);
    expect(storage.cacheAnalysis).not.toHaveBeenCalled();
  });

  it('still returns the analysis when caching fails', async () => {
    storage.cacheAnalysis.mockRejectedValue(new Error('quota'));
    await expect(service.getAnalysis(request())).resolves.toMatchObject({ score: '70.00' });
  });

  it('propagates analysis errors and allows retrying', async () => {
    analyze.mockRejectedValueOnce(new Error('rate limited'));
    await expect(service.getAnalysis(request())).rejects.toThrow('rate limited');

    await expect(service.getAnalysis(request())).resolves.toMatchObject({ score: '70.00' });
  });
});
