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
  private isAnalyzing: boolean = false;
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
    if (this.isAnalyzing) {
      debugLog('analysis', 'Analysis already in progress');
      return null;
    }

    this.isAnalyzing = true;

    try {
      const repoInfo = this.getRepoInfoFromUrl();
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
      this.isAnalyzing = false;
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

  /**
   * Notify background script about analysis completion
   */
  public notifyAnalysisComplete(result: AnalysisResult): void {
    this.messageService.sendAnalysisComplete(result).catch(error => {
      errorHandler.handleError(error as Error, 'messaging');
    });
  }
}

// Export the singleton instance
export const repoAnalyzer = RepoAnalyzer.getInstance();
