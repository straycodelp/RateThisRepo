import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { repoCacheKey } from '@/utils/analysis-cache';
import { ACTIONS } from '@/utils/constants';
import { debugLog, errorLog } from '@/utils/debug';
import { parseRepoFromUrl } from '@/utils/github-url';
import { RepositoryAnalyzer } from '@/utils/repository-analyzer';
import { hasTokenConsent } from '@/utils/token-consent';

import { StorageService } from './StorageService';

/**
 * Runs repository analyses in the background context.
 *
 * Keeping this out of the content script means the GitHub token never
 * enters the context that runs inside github.com pages.
 */

export interface RunAnalysisRequest {
  forceRefresh: boolean;
  owner: string;
  repo: string;
}

interface AnalysisServiceDeps {
  createAnalyzer: (owner: string, repo: string, token: null | string) => Analyzer;
  /** Whether the user allows sending the token (Firefox data collection consent) */
  hasTokenConsent: () => Promise<boolean>;
  now: () => Date;
  storage: Pick<typeof StorageService, 'cacheAnalysis' | 'getCachedAnalysis' | 'getGithubToken'>;
}

interface Analyzer {
  analyze(now: Date): Promise<AnalysisResult>;
}

const defaultDeps: AnalysisServiceDeps = {
  createAnalyzer: (owner, repo, token) => new RepositoryAnalyzer(owner, repo, token),
  hasTokenConsent: () => hasTokenConsent(),
  now: () => new Date(),
  storage: StorageService,
};

export class AnalysisService {
  private readonly deps: AnalysisServiceDeps;
  /** Analyses in progress, by repository: concurrent requests share one run */
  private readonly inFlight = new Map<string, Promise<AnalysisResult>>();

  constructor(deps: Partial<AnalysisServiceDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  /**
   * Get the analysis of a repository: a fresh cached one unless
   * `forceRefresh` is set, otherwise a new analysis (then cached)
   */
  public async getAnalysis(request: RunAnalysisRequest): Promise<AnalysisResult> {
    const key = repoCacheKey(request.owner, request.repo);

    if (!request.forceRefresh) {
      const cached = await this.deps.storage.getCachedAnalysis(key);
      if (cached) {
        debugLog('analysis', `Serving cached analysis for ${key}`);
        return cached;
      }
    }

    const running = this.inFlight.get(key);
    if (running) return running;

    const run = this.runAnalysis(request).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, run);
    return run;
  }

  private async runAnalysis({ owner, repo }: RunAnalysisRequest): Promise<AnalysisResult> {
    const [savedToken, consent] = await Promise.all([
      this.deps.storage.getGithubToken(),
      this.deps.hasTokenConsent(),
    ]);
    const token = consent ? savedToken : null;
    const now = this.deps.now();

    debugLog('analysis', `Analyzing ${owner}/${repo} (${token ? 'GraphQL' : 'REST'})`);
    const analysis = await this.deps.createAnalyzer(owner, repo, token).analyze(now);
    const result: AnalysisResult = { ...analysis, analyzedAt: now.toISOString() };

    // Estimates (search limit reached) are not cached: the next request may get exact figures
    if (result.metricsExact === false) {
      debugLog('analysis', `Not caching estimated figures for ${owner}/${repo}`);
      return result;
    }

    // A cache failure must not hide a successful analysis
    await this.deps.storage.cacheAnalysis(result).catch(error => {
      errorLog('storage', 'Could not cache analysis result:', error);
    });

    return result;
  }
}

/**
 * Validate a run-analysis message coming from a content script.
 * Owner and repository must form a valid GitHub repository path.
 * @returns The request, or null when the message is malformed
 */
export function parseRunAnalysisRequest(message: unknown): null | RunAnalysisRequest {
  if (typeof message !== 'object' || message === null) return null;
  const { action, forceRefresh, owner, repo } = message as Record<string, unknown>;

  if (action !== ACTIONS.RUN_ANALYSIS) return null;
  if (typeof owner !== 'string' || typeof repo !== 'string') return null;
  if (forceRefresh !== undefined && typeof forceRefresh !== 'boolean') return null;

  const parsed = parseRepoFromUrl(`https://github.com/${owner}/${repo}`);
  if (!parsed || parsed.username !== owner || parsed.repoName !== repo) return null;

  return { forceRefresh: forceRefresh ?? false, owner, repo };
}
