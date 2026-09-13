import { AnalysisResult } from '@/interfaces/analysis.interface';
import { MessageService } from '@/services/MessageService';
import { StorageService } from '@/services/StorageService';
import { debugLog, errorLog } from '@/utils/debug';
import { parseRepoFromUrl, RepoInfo } from '@/utils/github-url';
import { RepositoryAnalyzer } from '@/utils/repository-analyzer';

import { errorHandler } from './error-handler';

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
   * Analyze the current repository.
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
      const fullName = `${repoInfo.username}/${repoInfo.repoName}`;

      if (!options.forceRefresh) {
        const cached = await StorageService.getCachedAnalysis(fullName);
        if (cached) {
          debugLog('analysis', `Using cached analysis for ${fullName}`);
          return cached;
        }
      }

      debugLog('analysis', `Starting repository analysis for ${fullName}`);
      const token = await StorageService.getGithubToken();
      const analyzer = new RepositoryAnalyzer(repoInfo.username, repoInfo.repoName, token);
      const result: AnalysisResult = {
        ...(await analyzer.analyze()),
        analyzedAt: new Date().toISOString(),
      };

      // A cache failure must not hide a successful analysis
      await StorageService.cacheAnalysis(result).catch(error => {
        errorLog('storage', 'Could not cache analysis result:', error);
      });

      debugLog('analysis', 'Analysis complete');
      return result;
    } catch (error) {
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
