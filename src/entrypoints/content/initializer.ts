import { type ContentScriptContext } from 'wxt/utils/content-script-context';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { type StateEventHandler } from '@/interfaces/events.interface';
import { StateManager } from '@/services/StateManager';
import { StorageService } from '@/services/StorageService';
import { ThemeService } from '@/ui/services/ThemeService';
import { debugLog, errorLog } from '@/utils/debug';
import { parseRepoFromUrl } from '@/utils/github-url';
import { normalizeThemePreference } from '@/utils/theme';

import { buttonManager } from './button-manager';
import { errorHandler } from './error-handler';
import { messageHandler } from './message-handler';
import { panelManager } from './panel-manager';
import { repoAnalyzer } from './repo-analyzer';
import { showReloadNotice } from './stale-context';

/**
 * Content script initializer
 * - Coordinates the initialization of all content script components
 */
export class Initializer {
  private static instance: Initializer;
  private bodyObserver: MutationObserver | null = null;
  private ctx!: ContentScriptContext;
  private isInitialized = false;
  private stateManager: StateManager;

  private constructor() {
    // Private constructor to enforce singleton
    this.stateManager = StateManager.getInstance();
  }

  /**
   * Get the singleton instance of the Initializer
   */
  public static getInstance(): Initializer {
    if (!Initializer.instance) {
      Initializer.instance = new Initializer();
    }
    return Initializer.instance;
  }

  /**
   * Clean up resources when content script is invalidated
   */
  public cleanup(): void {
    this.bodyObserver?.disconnect();
    this.bodyObserver = null;
    panelManager.cleanup();
    buttonManager.cleanup();
    ThemeService.getInstance().destroy();
    this.stateManager.destroy();
    this.isInitialized = false;

    debugLog('lifecycle', 'Content script resources cleaned up');
  }

  /**
   * Initialize all components
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      debugLog('lifecycle', 'Content script already initialized');
      return;
    }

    try {
      debugLog('lifecycle', 'Starting content script initialization');

      // Register toggle panel callback
      buttonManager.setToggleCallback(this.toggleAnalysisPanel.bind(this));

      // Initialize state manager
      await this.stateManager.initialize();

      // Register message handlers - using new approach
      messageHandler.registerMessageHandlers();

      // Setup event listeners
      this.setupEventListeners();

      // Load options
      await messageHandler.loadOptions();

      // Theme: follow the user preference, GitHub's color mode and the system
      const { theme } = await StorageService.getOptions();
      ThemeService.getInstance().setPreference(theme);
      ThemeService.getInstance().start();

      // Check if we're on a GitHub repo page and initialize if needed
      await this.initializeOnGitHub();

      // GitHub (Turbo) can replace <body>, detaching our UI: remount it
      this.watchBodyReplacement();

      this.isInitialized = true;
      debugLog('lifecycle', 'Content script initialization complete');
    } catch (error) {
      errorLog('lifecycle', 'Error initializing content script:', error);

      try {
        // Try to show an error notification
        errorHandler.handleError(error as Error, 'lifecycle');
      } catch (displayError) {
        // Last resort - log to console if even error display fails
        errorLog('lifecycle', 'Content script initialization failed:', displayError);
        // log the original error too - precaution, it may not be necessary
        errorLog('lifecycle', 'Original initialization error:', error);
      }
    }
  }

  /**
   * Set the context for the initializer
   */
  public setContext(ctx: ContentScriptContext): void {
    this.ctx = ctx;

    // GitHub navigates between pages without full reloads (Turbo):
    // re-evaluate the page whenever the URL changes
    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      this.handleLocationChange(newUrl.href).catch(error => {
        errorLog('lifecycle', 'Error handling location change:', error);
      });
    });

    // Pass context to other managers
    errorHandler.setContext(ctx);
    panelManager.setContext(ctx);
    buttonManager.setContext(ctx);
  }

  /**
   * Analyze the current repository
   */
  private async analyzeRepository(): Promise<void> {
    try {
      debugLog('analysis', 'Starting repository analysis');
      this.stateManager.notifyAnalysisStarted();

      // Analyze repository
      const result = await repoAnalyzer.analyzeRepository();

      if (result) {
        await this.stateManager.saveAnalysisResult(result);

        // The user may have navigated to another repository meanwhile
        if (this.isAnalysisForCurrentPage(result)) {
          await this.stateManager.setPanelVisibility(true);
        }
      }
    } catch (error) {
      errorLog('analysis', 'Error in repository analysis flow:', error);
      this.stateManager.notifyAnalysisError(error as Error);
      errorHandler.handleError(error as Error, 'analysis');
    }
  }

  /**
   * React to in-page navigation: hide stale UI when leaving a repository
   * or switching to a different one
   */
  private async handleLocationChange(url: string): Promise<void> {
    // A failed start (e.g. a transient error) is retried on the next navigation
    if (!this.isInitialized) {
      await this.initialize();
      return;
    }

    const state = this.stateManager.getState();
    const analysisMatches = this.isAnalysisForCurrentPage(state.repoAnalysis);
    debugLog('lifecycle', 'Location changed', { analysisMatches, url });

    if (state.isPanelVisible && !analysisMatches) {
      await this.stateManager.setPanelVisibility(false);
    }

    await this.initializeOnGitHub();
  }

  /**
   * Remove our UI and ask the user to reload the page
   */
  private handleStaleContext(): void {
    debugLog('lifecycle', 'Extension context invalidated: asking to reload the page');
    showReloadNotice();
    try {
      this.cleanup();
    } catch (error) {
      // Cleanup touches extension APIs that may already be gone
      debugLog('lifecycle', 'Partial cleanup after invalidation:', error);
    }
  }

  /**
   * Check if we're on a GitHub repository page and initialize if needed
   */
  private async initializeOnGitHub(): Promise<void> {
    try {
      const options = await StorageService.getOptions();
      const showButton = options?.showFloatingButton ?? true;

      if (!repoAnalyzer.isGitHubRepoPage()) {
        debugLog('lifecycle', 'Not on a GitHub repository page');
        buttonManager.initializeButton(false);
        return;
      }

      debugLog('lifecycle', 'On GitHub repository page, initializing components');

      // Initialize button based on option
      await buttonManager.initializeButton(showButton);

      // Only handle panel if button is shown
      if (showButton) {
        const state = this.stateManager.getState();
        if (state.isPanelVisible && this.isAnalysisForCurrentPage(state.repoAnalysis)) {
          await panelManager.displayAnalysisPanel(state.repoAnalysis);
          buttonManager.setButtonActive(true);
        } else {
          buttonManager.setButtonActive(false);
        }
      }
    } catch (error) {
      errorLog('lifecycle', 'Error loading options:', error);
      // Hide button on errors as a safe default
      buttonManager.initializeButton(false);
    }
  }

  /**
   * Whether an analysis result belongs to the repository currently displayed
   */
  private isAnalysisForCurrentPage(
    analysis: AnalysisResult | null | undefined
  ): analysis is AnalysisResult {
    if (!analysis) return false;
    const repo = parseRepoFromUrl(window.location.href);
    if (!repo) return false;
    return analysis.repoName.toLowerCase() === `${repo.username}/${repo.repoName}`.toLowerCase();
  }

  /**
   * Remount the button and the open panel after GitHub replaced <body>
   */
  private async remountDetachedUi(): Promise<void> {
    if (!buttonManager.isButtonDetached() && !panelManager.isPanelDetached()) return;
    debugLog('ui', 'Page body was replaced: remounting UI');

    await this.initializeOnGitHub();
    const state = this.stateManager.getState();
    if (state.isPanelVisible && this.isAnalysisForCurrentPage(state.repoAnalysis)) {
      await panelManager.displayAnalysisPanel(state.repoAnalysis);
    }
  }

  /**
   * Setup state event listeners
   */
  private setupEventListeners(): void {
    // Panel visibility changed
    const panelVisibilityHandler: StateEventHandler<boolean> = isVisible => {
      if (isVisible === undefined) return;

      debugLog('state', `Panel visibility changed: ${isVisible}`);

      if (isVisible) {
        const state = this.stateManager.getState();
        if (this.isAnalysisForCurrentPage(state.repoAnalysis)) {
          panelManager.displayAnalysisPanel(state.repoAnalysis);
        }
      } else {
        panelManager.hideAnalysisPanel();
      }

      // Update toggle button
      buttonManager.setButtonActive(isVisible);
    };
    this.stateManager.on('panel:visibility-changed', panelVisibilityHandler);

    // Analysis completed
    const analysisCompletedHandler: StateEventHandler<AnalysisResult> = data => {
      if (!data) return;

      debugLog('state', 'Analysis completed, data received');

      // If panel should be visible, display it
      const state = this.stateManager.getState();
      if (state.isPanelVisible && this.isAnalysisForCurrentPage(data)) {
        panelManager.displayAnalysisPanel(data);
      }
    };
    this.stateManager.on('analysis:completed', analysisCompletedHandler);

    // Options changed
    const optionsChangedHandler: StateEventHandler<Record<string, unknown>> = options => {
      if (!options) return;

      debugLog('state', 'Options changed:', options);
      const showFloatingButton = (options.showFloatingButton as boolean | undefined) ?? true;
      buttonManager.initializeButton(showFloatingButton && repoAnalyzer.isGitHubRepoPage());

      ThemeService.getInstance().setPreference(normalizeThemePreference(options.theme));

      // Weights may have changed: re-render the open panel
      const state = this.stateManager.getState();
      if (state.isPanelVisible && this.isAnalysisForCurrentPage(state.repoAnalysis)) {
        panelManager.displayAnalysisPanel(state.repoAnalysis);
      }
    };
    this.stateManager.on('options:changed', optionsChangedHandler);
  }

  /**
   * Toggle analysis panel visibility
   */
  private toggleAnalysisPanel(): void {
    // The extension was reloaded or updated under this page: nothing will work
    // until the page is reloaded, so say so instead of failing on every call
    if (this.ctx?.isInvalid) {
      this.handleStaleContext();
      return;
    }

    const state = this.stateManager.getState();
    debugLog('ui', 'Toggle panel called, current visibility:', state.isPanelVisible);

    if (state.isPanelVisible) {
      // Hide panel
      this.stateManager.setPanelVisibility(false).catch(error => {
        errorLog('ui', 'Error hiding panel:', error);
        errorHandler.handleError(error as Error, 'ui');
      });
    } else {
      // Always ask the background: it serves a fresh cached analysis instantly,
      // so an old stored result (possibly from a previous version) is never shown
      this.analyzeRepository();
    }
  }

  /**
   * Observe <html> children: Turbo navigations swap the whole <body> element
   */
  private watchBodyReplacement(): void {
    if (this.bodyObserver) return;
    this.bodyObserver = new MutationObserver(() => {
      this.remountDetachedUi().catch(error => {
        errorLog('ui', 'Error remounting UI:', error);
      });
    });
    this.bodyObserver.observe(document.documentElement, { childList: true });
  }
}

// Export the singleton instance
export const initializer = Initializer.getInstance();
