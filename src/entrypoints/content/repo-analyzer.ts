import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { type AnalysisResponse, type ErrorResponse } from '@/interfaces/messaging.interface';
import { MessageService } from '@/services/MessageService';
import { ACTIONS } from '@/utils/constants';
import { debugLog } from '@/utils/debug';
import { parseRepoFromUrl, type RepoInfo } from '@/utils/github-url';

import { errorHandler } from './error-handler';
import { isContextInvalidatedError, showReloadNotice } from './stale-context';

/**
 * RepoAnalyzer - Manages repository detection and analysis operations
 */
export class RepoAnalyzer {
  private static instance: RepoAnalyzer;
  /** Repositories with an analysis in progress (lowercase owner/repo) */
  private inFlight = new Set<string>();
  private messageService: MessageService;

  private constructor() {
    // Private constructor to enforce singleton
    this.messageService = MessageService.getInstance();
  }

  /**
   * Get the singleton instance of the RepoAnalyzer
   */
  public static getInstance(): RepoAnalyzer {
    if (!RepoAnalyzer.instance) {
      RepoAnalyzer.instance = new RepoAnalyzer();
    }
    return RepoAnalyzer.instance;
  }

  /**
   * Analyze the current repository (in the background context).
   * A fresh cached analysis is reused unless `forceRefresh` is set.
   */
  public async analyzeRepository(
    options: { forceRefresh?: boolean } = {}
  ): Promise<AnalysisResult | null> {
    const repoInfo = this.getRepoInfoFromUrl();
    const key = repoInfo ? `${repoInfo.username}/${repoInfo.repoName}`.toLowerCase() : null;
    // A second click while this repository is being analyzed is ignored;
    // another repository can still be analyzed in the meantime
    if (key && this.inFlight.has(key)) {
      debugLog('analysis', `Analysis of ${key} already in progress`);
      return null;
    }
    if (key) this.inFlight.add(key);

    try {
      if (!repoInfo) {
        throw new Error('Not on a GitHub repository page');
      }
      // The background owns the token and the cache, and runs the analysis
      const response = await this.messageService.sendMessage<AnalysisResponse | ErrorResponse>({
        action: ACTIONS.RUN_ANALYSIS,
        forceRefresh: options.forceRefresh ?? false,
        owner: repoInfo.username,
        repo: repoInfo.repoName,
      });

      if (!response?.success || !('data' in response) || !response.data) {
        const message = response && 'error' in response ? response.error : undefined;
        throw new Error(message || 'Analysis failed');
      }
      const result = response.data;

      debugLog('analysis', 'Analysis complete');
      return result;
    } catch (error) {
      if (isContextInvalidatedError(error)) {
        // Not an analysis failure: the extension was reloaded under this page
        showReloadNotice();
        return null;
      }
      errorHandler.handleError(error as Error, 'analysis');
      return null;
    } finally {
      if (key) this.inFlight.delete(key);
    }
  }

  /**
   * Get the repository information from the current URL
   */
  public getRepoInfoFromUrl(): null | RepoInfo {
    return parseRepoFromUrl(window.location.href);
  }

  /**
   * Check if we're on a GitHub repository page
   */
  public isGitHubRepoPage(): boolean {
    return this.getRepoInfoFromUrl() !== null;
  }
}

// Export the singleton instance
export const repoAnalyzer = RepoAnalyzer.getInstance();
