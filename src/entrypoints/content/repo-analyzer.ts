import { AnalysisResult } from '@/interfaces/analysis.interface';
import { MessageService } from '@/services/MessageService';
import { debugLog } from '@/utils/debug';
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
   * Analyze the current repository
   */
  public async analyzeRepository(): Promise<AnalysisResult | null> {
    if (this.isAnalyzing) {
      debugLog('analysis', 'Analysis already in progress');
      return null;
    }

    this.isAnalyzing = true;

    try {
      debugLog('analysis', 'Starting repository analysis');

      // Get repository information
      const repoInfo = this.getRepoInfoFromUrl();
      if (!repoInfo) {
        throw new Error('Not on a GitHub repository page');
      }

      // Create repository analyzer instance
      const analyzer = new RepositoryAnalyzer(repoInfo.username, repoInfo.repoName);

      // Analyze the repository
      const result = await analyzer.analyze();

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
