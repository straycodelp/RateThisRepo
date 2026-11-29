import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { ACTIONS } from '@/utils/constants';

const mocks = vi.hoisted(() => ({
  handleError: vi.fn(),
  sendMessage: vi.fn(),
  showReloadNotice: vi.fn(),
}));

vi.mock('@/services/MessageService', () => ({
  MessageService: {
    getInstance: () => ({ sendAnalysisComplete: vi.fn(), sendMessage: mocks.sendMessage }),
  },
}));

vi.mock('@/entrypoints/content/stale-context', async importOriginal => ({
  ...(await importOriginal<typeof import('@/entrypoints/content/stale-context')>()),
  showReloadNotice: mocks.showReloadNotice,
}));

vi.mock('@/entrypoints/content/error-handler', () => ({
  errorHandler: { handleError: mocks.handleError },
}));

const analysis = { repoName: 'owner/repo', score: '70.00' } as unknown as AnalysisResult;

describe('RepoAnalyzer (content script)', () => {
  let repoAnalyzer: typeof import('@/entrypoints/content/repo-analyzer').repoAnalyzer;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubGlobal('window', { location: { href: 'https://github.com/owner/repo/issues' } });
    mocks.sendMessage.mockResolvedValue({ data: analysis, success: true });
    ({ repoAnalyzer } = await import('@/entrypoints/content/repo-analyzer'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the background to analyze the current repository', async () => {
    const result = await repoAnalyzer.analyzeRepository();

    expect(result).toEqual(analysis);
    expect(mocks.sendMessage).toHaveBeenCalledWith({
      action: ACTIONS.RUN_ANALYSIS,
      forceRefresh: false,
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('forwards forceRefresh', async () => {
    await repoAnalyzer.analyzeRepository({ forceRefresh: true });
    expect(mocks.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ forceRefresh: true }));
  });

  it('shows the error reported by the background and returns null', async () => {
    mocks.sendMessage.mockResolvedValue({
      error: 'GitHub API rate limit exceeded.',
      success: false,
    });

    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    const [error, context] = mocks.handleError.mock.calls[0] ?? [];
    expect(error.message).toBe('GitHub API rate limit exceeded.');
    expect(context).toBe('analysis');
  });

  it('handles a missing or malformed response', async () => {
    mocks.sendMessage.mockResolvedValue(undefined);
    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    expect(mocks.handleError.mock.calls[0]?.[0]?.message).toBe('Analysis failed');
  });

  it('handles messaging failures (e.g. extension reloaded)', async () => {
    mocks.sendMessage.mockRejectedValue(new Error('Could not establish connection.'));
    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    expect(mocks.handleError).toHaveBeenCalled();
  });

  it('asks to reload the page instead of reporting an error after an extension update', async () => {
    mocks.sendMessage.mockRejectedValue(new Error('Extension context invalidated.'));

    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();

    expect(mocks.showReloadNotice).toHaveBeenCalledTimes(1);
    expect(mocks.handleError).not.toHaveBeenCalled();
  });

  it('does nothing outside repository pages', async () => {
    vi.stubGlobal('window', { location: { href: 'https://github.com/settings/profile' } });

    await expect(repoAnalyzer.analyzeRepository()).resolves.toBeNull();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });
});
