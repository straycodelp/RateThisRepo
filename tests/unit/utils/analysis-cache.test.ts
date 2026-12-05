import { describe, expect, it } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import {
  type AnalysisCache,
  CACHE_MAX_ENTRIES,
  CACHE_TTL_MS,
  getFreshResult,
  INCOMPLETE_CACHE_TTL_MS,
  repoCacheKey,
  withCachedResult,
} from '@/utils/analysis-cache';

const NOW = Date.UTC(2025, 5, 1, 12);

const result = (repoName: string): AnalysisResult =>
  ({ repoName, score: '50.00' }) as unknown as AnalysisResult;

describe('repoCacheKey', () => {
  it('is case-insensitive', () => {
    expect(repoCacheKey('Facebook', 'React')).toBe(repoCacheKey('facebook', 'react'));
  });

  it('parses an "owner/repo" string the same way', () => {
    expect(repoCacheKey('Facebook/React')).toBe('facebook/react');
  });
});

describe('getFreshResult', () => {
  const cache: AnalysisCache = {
    'a/fresh': { analyzedAt: NOW - 1000, result: result('a/fresh') },
    'a/stale': { analyzedAt: NOW - CACHE_TTL_MS - 1, result: result('a/stale') },
  };

  it('returns a fresh entry with its analysis date', () => {
    const hit = getFreshResult(cache, 'a/fresh', NOW);
    expect(hit?.repoName).toBe('a/fresh');
    expect(hit?.analyzedAt).toBe(new Date(NOW - 1000).toISOString());
  });

  it('ignores expired entries', () => {
    expect(getFreshResult(cache, 'a/stale', NOW)).toBeNull();
  });

  it('ignores entries dated in the future (e.g. after a clock change)', () => {
    const future: AnalysisCache = {
      'a/future': { analyzedAt: NOW + 24 * 60 * 60 * 1000, result: result('a/future') },
    };
    expect(getFreshResult(future, 'a/future', NOW)).toBeNull();
  });

  it('returns null for unknown repositories and empty caches', () => {
    expect(getFreshResult(cache, 'b/missing', NOW)).toBeNull();
    expect(getFreshResult(null, 'a/fresh', NOW)).toBeNull();
  });

  it('keeps results with missing data for a short time only', () => {
    const incomplete = { ...result('a/partial'), dataIncomplete: true };
    const partial: AnalysisCache = {
      'a/old': { analyzedAt: NOW - INCOMPLETE_CACHE_TTL_MS - 1, result: incomplete },
      'a/recent': { analyzedAt: NOW - 1000, result: incomplete },
    };
    expect(getFreshResult(partial, 'a/recent', NOW)).not.toBeNull();
    expect(getFreshResult(partial, 'a/old', NOW)).toBeNull();
  });

  it('ignores malformed entries', () => {
    const broken = { 'a/x': { analyzedAt: 'yesterday' } } as unknown as AnalysisCache;
    expect(getFreshResult(broken, 'a/x', NOW)).toBeNull();
  });
});

describe('withCachedResult', () => {
  it('returns a new cache without mutating the original', () => {
    const original: AnalysisCache = {};
    const updated = withCachedResult(original, 'a/b', result('a/b'), NOW);

    expect(original).toEqual({});
    expect(updated['a/b']?.analyzedAt).toBe(NOW);
  });

  it('drops expired entries', () => {
    const cache: AnalysisCache = {
      'old/repo': { analyzedAt: NOW - CACHE_TTL_MS - 1, result: result('old/repo') },
    };
    const updated = withCachedResult(cache, 'a/b', result('a/b'), NOW);
    expect(Object.keys(updated)).toEqual(['a/b']);
  });

  it('keeps at most CACHE_MAX_ENTRIES, evicting the oldest', () => {
    let cache: AnalysisCache = {};
    for (let i = 0; i < CACHE_MAX_ENTRIES + 5; i++) {
      cache = withCachedResult(cache, `o/r${i}`, result(`o/r${i}`), NOW - 10_000 + i);
    }

    expect(Object.keys(cache)).toHaveLength(CACHE_MAX_ENTRIES);
    expect(cache['o/r0']).toBeUndefined();
    expect(cache[`o/r${CACHE_MAX_ENTRIES + 4}`]).toBeDefined();
  });

  it('strips any previous analyzedAt from the stored result', () => {
    const updated = withCachedResult(
      {},
      'a/b',
      { ...result('a/b'), analyzedAt: '2000-01-01T00:00:00.000Z' },
      NOW
    );
    expect(updated['a/b']?.result.analyzedAt).toBeUndefined();
  });
});
