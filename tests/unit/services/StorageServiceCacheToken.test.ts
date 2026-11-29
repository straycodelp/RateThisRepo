import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { StorageService } from '@/services/StorageService';
import { CACHE_TTL_MS } from '@/utils/analysis-cache';

const result = (repoName: string): AnalysisResult =>
  ({ repoName, score: '42.00' }) as unknown as AnalysisResult;

describe('StorageService - GitHub token', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('returns null when no token is saved', async () => {
    await expect(StorageService.getGithubToken()).resolves.toBeNull();
  });

  it('saves and clears the token in local (not synced) storage', async () => {
    await StorageService.setGithubToken('ghp_token');
    await expect(StorageService.getGithubToken()).resolves.toBe('ghp_token');

    const local = await fakeBrowser.storage.local.get('githubToken');
    const sync = await fakeBrowser.storage.sync.get('githubToken');
    expect(local.githubToken).toBe('ghp_token');
    expect(sync.githubToken).toBeUndefined();

    await StorageService.setGithubToken(null);
    await expect(StorageService.getGithubToken()).resolves.toBeNull();
  });
});

describe('StorageService - analysis cache', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-01T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null for repositories that were never analyzed', async () => {
    await expect(StorageService.getCachedAnalysis('a/b')).resolves.toBeNull();
  });

  it('stores results per repository, case-insensitively', async () => {
    await StorageService.cacheAnalysis(result('Owner/Repo'));
    await StorageService.cacheAnalysis(result('other/repo'));

    const hit = await StorageService.getCachedAnalysis('owner/repo');
    expect(hit?.repoName).toBe('Owner/Repo');
    expect(hit?.analyzedAt).toBe('2025-06-01T12:00:00.000Z');
    expect((await StorageService.getCachedAnalysis('other/repo'))?.repoName).toBe('other/repo');
  });

  it('expires results after the TTL', async () => {
    await StorageService.cacheAnalysis(result('a/b'));
    vi.setSystemTime(Date.now() + CACHE_TTL_MS + 1);
    await expect(StorageService.getCachedAnalysis('a/b')).resolves.toBeNull();
  });

  it('keeps every entry when analyses are cached concurrently', async () => {
    await Promise.all([
      StorageService.cacheAnalysis(result('a/one')),
      StorageService.cacheAnalysis(result('b/two')),
      StorageService.cacheAnalysis(result('c/three')),
    ]);

    for (const name of ['a/one', 'b/two', 'c/three']) {
      expect(await StorageService.getCachedAnalysis(name)).not.toBeNull();
    }
  });

  it('clears the cache when the token changes (results depend on access)', async () => {
    await StorageService.cacheAnalysis(result('a/b'));
    await StorageService.setGithubToken('ghp_new');
    await expect(StorageService.getCachedAnalysis('a/b')).resolves.toBeNull();

    await StorageService.cacheAnalysis(result('a/b'));
    await StorageService.setGithubToken(null);
    await expect(StorageService.getCachedAnalysis('a/b')).resolves.toBeNull();
  });

  it('can clear the whole cache', async () => {
    await StorageService.cacheAnalysis(result('a/b'));
    await StorageService.clearAnalysisCache();
    await expect(StorageService.getCachedAnalysis('a/b')).resolves.toBeNull();
  });
});
