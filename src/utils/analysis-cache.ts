import { type AnalysisResult } from '@/interfaces/analysis.interface';

/**
 * Per-repository analysis cache.
 * Pure functions: callers load the cache from storage and save the returned copy.
 */

export type AnalysisCache = Record<string, AnalysisCacheEntry>;

export interface AnalysisCacheEntry {
  /** Epoch milliseconds of when the analysis was run */
  analyzedAt: number;
  result: AnalysisResult;
}

/** How long an analysis is reused before fetching fresh data */
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/** Upper bound on cached repositories, to keep storage usage small */
export const CACHE_MAX_ENTRIES = 30;

/** Results with missing data (a request failed) are retried sooner */
export const INCOMPLETE_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Get a fresh cached result, with `analyzedAt` set to the analysis date
 * @returns The cached result, or null if missing, expired or malformed
 */
export function getFreshResult(
  cache: AnalysisCache | null | undefined,
  key: string,
  now: number,
  ttlMs: number = CACHE_TTL_MS
): AnalysisResult | null {
  const entry = cache?.[key];
  if (!isValidEntry(entry) || !isFresh(entry, now, ttlMs)) return null;
  return { ...entry.result, analyzedAt: new Date(entry.analyzedAt).toISOString() };
}

/**
 * Normalised cache key for a repository.
 * Accepts either (owner, repo) or a single "owner/repo" string.
 */
export function repoCacheKey(ownerOrFullName: string, repoName?: string): string {
  const fullName = repoName === undefined ? ownerOrFullName : `${ownerOrFullName}/${repoName}`;
  return fullName.toLowerCase();
}

/**
 * Return a new cache containing the result, without expired entries and
 * trimmed to `maxEntries` (oldest first out)
 */
export function withCachedResult(
  cache: AnalysisCache | null | undefined,
  key: string,
  result: AnalysisResult,
  now: number,
  options: { maxEntries?: number; ttlMs?: number } = {}
): AnalysisCache {
  const { maxEntries = CACHE_MAX_ENTRIES, ttlMs = CACHE_TTL_MS } = options;
  const { analyzedAt: _ignored, ...storedResult } = result;

  const kept = Object.entries(cache ?? {}).filter(
    ([existingKey, entry]) =>
      existingKey !== key && isValidEntry(entry) && isFresh(entry, now, ttlMs)
  );

  const newest = [...kept, [key, { analyzedAt: now, result: storedResult }] as const]
    .sort(([, a], [, b]) => b.analyzedAt - a.analyzedAt)
    .slice(0, maxEntries);

  return Object.fromEntries(newest);
}

/** Tolerated clock difference for entries dated slightly in the future */
const CLOCK_SKEW_MS = 60_000;

function isFresh(entry: AnalysisCacheEntry, now: number, ttlMs: number): boolean {
  const age = now - entry.analyzedAt;
  const maxAge = entry.result.dataIncomplete ? Math.min(ttlMs, INCOMPLETE_CACHE_TTL_MS) : ttlMs;
  // An entry far in the future (clock changed) would otherwise stay fresh forever
  return age >= -CLOCK_SKEW_MS && age <= maxAge;
}

function isValidEntry(entry: unknown): entry is AnalysisCacheEntry {
  if (typeof entry !== 'object' || entry === null) return false;
  const candidate = entry as Partial<AnalysisCacheEntry>;
  return (
    typeof candidate.analyzedAt === 'number' &&
    Number.isFinite(candidate.analyzedAt) &&
    typeof candidate.result === 'object' &&
    candidate.result !== null
  );
}
