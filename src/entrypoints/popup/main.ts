import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { StorageService } from '@/services/StorageService';
import { formatCount, type IndicatorStatus, popularityStatus } from '@/ui/helpers/indicator-status';
import { applyPageTheme } from '@/ui/helpers/page-theme';
import { ACTIONS, STORAGE_KEYS } from '@/utils/constants';
import { errorLog } from '@/utils/debug';
import { parseRepoFromUrl } from '@/utils/github-url';
import { formatRelativeTime } from '@/utils/relative-time';
import { applyWeights } from '@/utils/score-weights';

const ANALYSIS_CACHE_KEY = 'analysisCache';

document.addEventListener('DOMContentLoaded', function () {
  // Apply the theme first to avoid a flash of the wrong palette
  StorageService.getOptions()
    .then(options => applyPageTheme(options.theme))
    .catch(error => errorLog('popup', 'Error loading theme:', error));

  // Get DOM elements
  const notGithubMessage = document.getElementById('not-github') as HTMLElement;
  const githubContent = document.getElementById('github-content') as HTMLElement;
  const analyzeBtn = document.getElementById('analyze-btn') as HTMLButtonElement;
  const analyzeError = document.getElementById('analyze-error') as HTMLElement;
  const showPanelBtn = document.getElementById('show-panel-btn') as HTMLButtonElement;
  const recentSummary = document.getElementById('recent-summary') as HTMLElement;
  const optionsBtn = document.getElementById('options-btn') as HTMLButtonElement;

  // UI State
  let isPanelVisible = false;
  let hasAnalysisData = false;
  /** "owner/repo" of the active tab, or null when it is not a repository page */
  let currentRepo: null | string = null;
  let currentTabId: null | number = null;

  // Check if we're on a GitHub repository page
  browser.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    const repo = parseRepoFromUrl(tabs[0]?.url || '');
    currentRepo = repo ? `${repo.username}/${repo.repoName}` : null;
    currentTabId = tabs[0]?.id ?? null;

    if (currentRepo) {
      notGithubMessage.classList.add('hidden');
      githubContent.classList.remove('hidden');

      // Load state immediately when popup opens
      loadStateFromStorage();
    } else {
      notGithubMessage.classList.remove('hidden');
      githubContent.classList.add('hidden');
    }
  });

  // Set up button click handlers
  analyzeBtn.addEventListener('click', function () {
    runAnalysis();
  });

  showPanelBtn.addEventListener('click', function () {
    toggleAnalysisPanel();
  });

  optionsBtn.addEventListener('click', function () {
    // Open options page
    browser.runtime.openOptionsPage();
  });

  /**
   * Load state from storage and update the UI.
   * Only the analysis of the repository open in the active tab is shown.
   */
  async function loadStateFromStorage(): Promise<void> {
    try {
      const [panelVisible, analysis, options] = await Promise.all([
        getTabPanelVisibility(),
        currentRepo ? StorageService.getCachedAnalysis(currentRepo) : Promise.resolve(null),
        StorageService.getOptions(),
      ]);

      isPanelVisible = panelVisible;
      hasAnalysisData = analysis !== null;

      if (analysis) {
        displayRecentAnalysis(applyWeights(analysis, options.scoreWeights));
      } else {
        recentSummary.classList.add('hidden');
      }

      updateUIBasedOnState();
    } catch (error) {
      errorLog('popup', 'Error loading state:', error);
    }
  }

  /**
   * Panel visibility is per tab: ask the tab's content script
   */
  async function getTabPanelVisibility(): Promise<boolean> {
    if (currentTabId === null) return false;
    try {
      const state = await browser.tabs.sendMessage(currentTabId, { action: ACTIONS.GET_STATE });
      return (state as undefined | { isPanelVisible?: unknown })?.isPanelVisible === true;
    } catch {
      // The content script may not be loaded yet (e.g. tab still loading)
      return false;
    }
  }

  /**
   * Update the UI based on current state
   */
  function updateUIBasedOnState(): void {
    // Show/hide analysis panel button
    if (hasAnalysisData) {
      showPanelBtn.classList.remove('hidden');
    } else {
      showPanelBtn.classList.add('hidden');
    }

    // Update panel button text
    updatePanelButtonText();
  }

  /**
   * Run a fresh repository analysis (bypasses the cache)
   */
  function runAnalysis(): void {
    browser.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      const tabId = tabs[0]?.id;
      if (!tabId) return;

      analyzeBtn.textContent = 'Analyzing...';
      analyzeBtn.disabled = true;
      showAnalyzeError(null);

      const resetButton = () => {
        analyzeBtn.textContent = 'Analyze Repository';
        analyzeBtn.disabled = false;
      };

      // The content script responds once the analysis is saved
      browser.tabs
        .sendMessage(tabId, { action: ACTIONS.ANALYZE_REPO, forceRefresh: true })
        .then(response => {
          const result = response as undefined | { error?: string; success?: boolean };
          if (result && result.success === false) {
            showAnalyzeError(result.error || 'The analysis failed. Please try again.');
          }
        })
        .catch(error => {
          // No content script in the tab: opened before the extension was installed
          // or updated, or still loading
          errorLog('popup', 'Error requesting analysis:', error);
          showAnalyzeError('Could not reach the page. Reload the GitHub tab and try again.');
        })
        .finally(() => {
          resetButton();
          loadStateFromStorage();
        });
    });
  }

  /**
   * Show (or clear, with null) an error below the Analyze button
   */
  function showAnalyzeError(message: null | string): void {
    analyzeError.textContent = message ?? '';
    analyzeError.classList.toggle('hidden', message === null);
  }

  /**
   * Toggle the analysis panel visibility
   */
  function toggleAnalysisPanel(): void {
    browser.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      const tabId = tabs[0]?.id;
      if (tabId) {
        // Determine action based on current state
        const action = isPanelVisible ? ACTIONS.HIDE_PANEL : ACTIONS.SHOW_PANEL;

        // Send message to content script
        browser.tabs.sendMessage(tabId, { action }, function (response) {
          if (response && response.success) {
            // Update local state
            isPanelVisible = response.isPanelVisible;

            // Update UI
            updateUIBasedOnState();
          } else {
            // If failed, refresh state from storage
            loadStateFromStorage();
          }
        });
      }
    });
  }

  /**
   * Update the panel button text based on panel visibility
   */
  function updatePanelButtonText(): void {
    showPanelBtn.textContent = isPanelVisible ? 'Hide Analysis Panel' : 'Show Analysis Panel';
  }

  /**
   * Display analysis results in the popup
   */
  function displayRecentAnalysis(analysis: AnalysisResult): void {
    // Show the recent analysis section
    recentSummary.classList.remove('hidden');

    // Fill in the data
    const repoNameElement = document.querySelector('.repo-name');
    const scoreValueElement = document.querySelector('.score-value');

    if (repoNameElement) repoNameElement.textContent = analysis.repoName;

    const analyzedAtElement = document.querySelector('.analyzed-at');
    if (analyzedAtElement) {
      const relative = formatRelativeTime(analysis.analyzedAt);
      const parts = [
        relative ? `Analyzed ${relative}` : null,
        analysis.weighting && !analysis.weighting.isDefault
          ? `Weights: ${analysis.weighting.label}`
          : null,
        (analysis.inactivityFactor ?? 1) < 1
          ? `Adjusted for inactivity (×${(analysis.inactivityFactor ?? 1).toFixed(2)})`
          : null,
      ].filter(Boolean);
      analyzedAtElement.textContent = parts.join(' · ');
    }
    const score = parseFloat(analysis.score);
    const measurable = Number.isFinite(score);
    if (scoreValueElement) {
      scoreValueElement.textContent = measurable ? `${analysis.score}/100` : 'not enough data';
    }

    // Update progress bar
    const progressBar = document.querySelector('.progress-bar') as HTMLElement | null;
    if (progressBar) {
      progressBar.style.width = measurable ? `${score}%` : '0%';

      // Set color based on score
      if (score >= 80) {
        progressBar.className = 'progress-bar bg-success';
      } else if (score >= 60) {
        progressBar.className = 'progress-bar bg-warning';
      } else {
        progressBar.className = 'progress-bar bg-error';
      }
    }

    // Add indicators
    const indicators = document.querySelector('.indicators');
    if (!indicators) return;

    indicators.innerHTML = '';

    // Add top 3 indicators
    const indicatorsToShow: Array<{ name: string; status: IndicatorStatus; value: string }> = [
      {
        name: 'Popularity',
        status: popularityStatus(analysis),
        value: `${formatCount(analysis.metrics.stars)} stars`,
      },
      {
        name: 'Activity',
        status: analysis.isActive,
        value: `Updated ${analysis.metrics.daysSinceLastUpdate} days ago`,
      },
      {
        name: 'Documentation',
        status: analysis.isWellDocumented,
        value: analysis.hasReadme ? 'Has README' : 'No README',
      },
    ];

    indicatorsToShow.forEach(ind => {
      const indicator = document.createElement('div');
      indicator.className = 'indicator';

      const [iconClass, iconSymbol] =
        ind.status === null
          ? ['indicator-neutral', '–']
          : ind.status
            ? ['indicator-success', '✓']
            : ['indicator-error', '✗'];

      const icon = document.createElement('div');
      icon.className = `indicator-icon ${iconClass}`;
      icon.textContent = iconSymbol;

      const label = document.createElement('div');
      label.className = 'indicator-label';
      const name = document.createElement('strong');
      name.textContent = `${ind.name}:`;
      label.append(name, ` ${ind.value}`);

      indicator.append(icon, label);

      indicators.appendChild(indicator);
    });
  }

  // Listen for storage changes to update UI in real-time
  browser.storage.onChanged.addListener(function (changes, namespace) {
    // Weights are synced options: recompute the displayed score
    if (namespace === 'sync') {
      if ('scoreWeights' in changes) loadStateFromStorage();
      if ('theme' in changes) {
        StorageService.getOptions().then(options => applyPageTheme(options.theme));
      }
      return;
    }
    if (namespace !== 'local') return;

    const analysisChanged =
      ANALYSIS_CACHE_KEY in changes ||
      STORAGE_KEYS.REPO_ANALYSIS in changes ||
      STORAGE_KEYS.HAS_ANALYSIS_DATA in changes;

    if (analysisChanged) {
      loadStateFromStorage();
    }
  });
});
