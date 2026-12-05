import { type ContentScriptContext } from 'wxt/utils/content-script-context';
import {
  createShadowRootUi,
  type ShadowRootContentScriptUi,
} from 'wxt/utils/content-script-ui/shadow-root';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { type ForkInfo } from '@/interfaces/snapshot.interface';
import { StateManager } from '@/services/StateManager';
import { brandMarkSvg } from '@/ui/helpers/brand-logo';
import { element, svgFromMarkup } from '@/ui/helpers/dom';
import { closesPanel } from '@/ui/helpers/escape-close';
import { IconHelper } from '@/ui/helpers/IconHelper';
import { formatCount } from '@/ui/helpers/indicator-status';
import { type AnalysisPanelMountData } from '@/ui/interfaces/ui-interfaces';
import { DragService } from '@/ui/services/DragService';
import { ThemeService } from '@/ui/services/ThemeService';
import { BUTTON_CLASSES } from '@/ui/styles/button-animations';
import { debugLog, errorLog } from '@/utils/debug';
import { describeInactivity } from '@/utils/inactivity';
import { formatRelativeTime } from '@/utils/relative-time';

import { DetailedMetricsPanel } from './DetailedMetricsPanel';
import { HealthIndicators } from './HealthIndicators';
import { ScoreDisplay } from './ScoreDisplay';

/** Shown when issue/PR figures are estimates rather than repository-wide totals */
const ESTIMATED_METRICS_NOTE =
  "Issue and pull request figures are estimated from the latest 100 items because GitHub's search limit (10 per minute without a token) was reached. Analyze again in a minute, or add a GitHub token in the options.";

/**
 * AnalysisPanel component responsible for showing analysis results
 */
export class AnalysisPanel {
  private closeCallback?: () => void;
  private contentContainer!: HTMLElement;
  private ctx: ContentScriptContext;
  private detailedMetricsPanel!: DetailedMetricsPanel;
  private dragService!: DragService;
  private headerBar!: HTMLElement;
  private healthIndicators!: HealthIndicators;
  private internalOverlay: HTMLElement | null = null;
  private scoreDisplay!: ScoreDisplay;
  private themeRoot: HTMLElement | null = null;
  private ui: null | ShadowRootContentScriptUi<AnalysisPanelMountData> = null;
  /**
   * Create a new analysis panel
   * @param closeCallback Optional callback that will be called when the panel is closed
   * @param ctx ContentScriptContext from WXT, required for proper operation
   */
  constructor(closeCallback: (() => void) | undefined, ctx: ContentScriptContext) {
    this.closeCallback = closeCallback;
    this.ctx = ctx;
    debugLog('ui', 'Creating AnalysisPanel with shadow DOM and Tailwind CSS');
  }

  /**
   * Hide the panel
   */
  public hide(): void {
    // An attribute, not style.display: inline host styles are overridden (see tailwind.css)
    this.ui?.shadowHost?.setAttribute('data-rtr-hidden', '');
  }

  /**
   * Initialize the UI components
   * Must be called after construction and before using the panel
   */
  public async initialize(): Promise<void> {
    try {
      this.ui = await createShadowRootUi(this.ctx, {
        anchor: 'body',
        mode: 'open',
        name: 'repo-evaluator-panel',
        onMount: (container, shadow, shadowHost) => {
          debugLog('ui', 'Mounting AnalysisPanel UI');

          container.classList.add(BUTTON_CLASSES.COMPONENT);
          this.themeRoot = container;
          ThemeService.getInstance().register(container);

          // Positioned by the :host([data-rtr-ui='panel']) rule in tailwind.css
          shadowHost.dataset.rtrUi = 'panel';

          this.internalOverlay = document.createElement('div');
          this.internalOverlay.style.position = 'absolute';
          this.internalOverlay.style.top = '0';
          this.internalOverlay.style.left = '0';
          this.internalOverlay.style.width = '100%';
          this.internalOverlay.style.height = '100%';
          this.internalOverlay.style.pointerEvents = 'none'; // Let events pass through by default

          const panelContainer = document.createElement('div');
          panelContainer.className = 'bg-white rounded-lg shadow-lg text-gray-800 font-sans';

          panelContainer.style.position = 'absolute';
          panelContainer.style.top = '20px';
          panelContainer.style.right = '20px';
          panelContainer.style.width = 'auto';
          panelContainer.style.maxWidth = '800px';
          // Ends above the floating button (bottom 20px + 78px with its padding)
          panelContainer.style.maxHeight = 'calc(100vh - 110px)';
          panelContainer.style.overflow = 'hidden';
          panelContainer.style.pointerEvents = 'auto'; // Make sure panel captures events

          this.createPanelElements(panelContainer);

          this.internalOverlay.appendChild(panelContainer);

          container.appendChild(this.internalOverlay);

          this.dragService = new DragService(panelContainer, this.headerBar);

          container.id = 'repo-evaluator-panel';

          document.addEventListener('keydown', this.onKeydown);

          // Handle wheel events to prevent page scrolling when interacting with the panel
          // while allowing scrolling within the content container
          panelContainer.addEventListener(
            'wheel',
            e => {
              // Always stop propagation to prevent events reaching the page
              e.stopPropagation();

              const isInContent = this.contentContainer.contains(e.target as Node);

              if (isInContent) {
                // Only allow scrolling within the content container
                const isScrollingUp = e.deltaY < 0;
                const isScrollingDown = e.deltaY > 0;
                const isAtTop = this.contentContainer.scrollTop === 0;
                const isAtBottom =
                  Math.abs(
                    this.contentContainer.scrollHeight -
                      this.contentContainer.scrollTop -
                      this.contentContainer.clientHeight
                  ) < 1;

                if ((isScrollingUp && isAtTop) || (isScrollingDown && isAtBottom)) {
                  e.preventDefault();
                }
              } else {
                // Not in content container, prevent default scrolling behavior
                e.preventDefault();
              }
            },
            { passive: false }
          );

          return {
            contentContainer: this.contentContainer,
            panelContainer,
          };
        },
        position: 'inline',
      });

      debugLog('ui', 'AnalysisPanel UI initialized successfully');
    } catch (error) {
      errorLog('ui', 'Error initializing AnalysisPanel:', error);
      throw error;
    }
  }

  /**
   * Whether the panel was mounted and then removed from the page by someone else
   * (e.g. GitHub replacing <body> during a Turbo navigation)
   */
  public isDetached(): boolean {
    return this.ui?.shadowHost?.isConnected === false;
  }

  /**
   * Mount the panel to the DOM
   */
  public async mount(): Promise<void> {
    if (!this.ui) {
      await this.initialize();
    }

    try {
      this.ui?.mount();
      debugLog('ui', 'AnalysisPanel mounted successfully');
    } catch (error) {
      errorLog('ui', 'Error mounting AnalysisPanel UI:', error);
      throw error;
    }
  }

  /**
   * Remove the panel from the DOM
   */
  public remove(): void {
    document.removeEventListener('keydown', this.onKeydown);
    if (this.themeRoot) {
      ThemeService.getInstance().unregister(this.themeRoot);
      this.themeRoot = null;
    }
    if (this.ui) {
      this.ui.remove();
      this.ui = null;
    }
  }

  /**
   * Populate the panel with analysis data
   * @param resultData Analysis results to display
   */
  public setData(resultData: AnalysisResult): void {
    if (!this.contentContainer) {
      errorLog('ui', 'Cannot set data: Panel not initialized');
      return;
    }

    if (!resultData) {
      errorLog('ui', 'Cannot set data: Invalid data provided');
      return;
    }

    this.contentContainer.replaceChildren();

    const header = element(
      'h2',
      'flex items-center text-xl font-semibold mt-6 mb-4 pb-2 border-b border-gray-200 text-gray-800'
    );
    header.append(
      IconHelper.createSvgIcon('repo'),
      element(
        'span',
        'ml-2 min-w-0 [overflow-wrap:anywhere]',
        `Repository Analysis: ${resultData.repoName}`
      )
    );
    this.contentContainer.appendChild(header);

    const description = document.createElement('div');
    description.className = 'italic text-gray-600 mb-4';
    description.textContent = resultData.description || 'No description provided';
    this.contentContainer.appendChild(description);

    if (resultData.fork) this.contentContainer.appendChild(forkLine(resultData.fork));

    // When the analysis was run (results may come from the cache) and how precise it is
    const metaLines = [
      formatRelativeTime(resultData.analyzedAt),
      isEstimated(resultData) ? ESTIMATED_METRICS_NOTE : null,
    ];
    const [analyzedAt, precisionNote] = metaLines;
    if (analyzedAt || precisionNote) {
      const meta = document.createElement('div');
      meta.className = 'text-xs text-gray-500 -mt-2 mb-4 space-y-1';
      if (analyzedAt) {
        const line = document.createElement('div');
        line.textContent = `Analyzed ${analyzedAt}`;
        meta.appendChild(line);
      }
      if (precisionNote) {
        const line = document.createElement('div');
        line.textContent = precisionNote;
        meta.appendChild(line);
      }
      this.contentContainer.appendChild(meta);
    }

    if (resultData.notRated) {
      this.scoreDisplay.setScore(Number.NaN, 'not rated');
    } else {
      this.scoreDisplay.setScore(parseFloat(resultData.score));
    }
    this.scoreDisplay.setWeighting(resultData.weighting);
    if (resultData.notRated) {
      this.scoreDisplay.setInactivityNote(resultData.notRated, 'ℹ️');
    } else {
      this.scoreDisplay.setInactivityNote(
        describeInactivity(
          resultData.inactivityFactor ?? 1,
          resultData.metrics.daysSinceLastUpdate,
          resultData.isArchived ?? false
        )
      );
    }
    this.contentContainer.appendChild(this.scoreDisplay.getElement());

    this.healthIndicators.setData(resultData);
    this.contentContainer.appendChild(this.healthIndicators.getElement());

    this.detailedMetricsPanel.setData(resultData);
    this.contentContainer.appendChild(this.detailedMetricsPanel.getElement());

    const footer = document.createElement('div');
    footer.className = 'mt-6 pt-4 border-t border-gray-200 text-xs text-gray-600';
    footer.append(
      element('p', 'mb-1', '⚠️ Note: This is an automated evaluation based on repository metrics.'),
      element(
        'p',
        '',
        "For a complete assessment, also consider code quality, community engagement, and the project's specific goals."
      )
    );

    this.contentContainer.appendChild(footer);
  }

  /**
   * Show the panel
   */
  public show(): void {
    this.ui?.shadowHost?.removeAttribute('data-rtr-hidden');
  }

  /**
   * Toggle the panel visibility
   */
  public toggle(): void {
    if (this.ui?.shadowHost?.hasAttribute('data-rtr-hidden')) {
      this.show();
    } else {
      this.hide();
    }
  }

  /** Close the panel (✕ button or Escape) and remember it as closed */
  private close(): void {
    StateManager.getInstance()
      .setPanelVisibility(false)
      .catch(error => {
        errorLog('ui', 'Error closing the panel:', error);
      });
    this.closeCallback?.();
  }

  /**
   * Create panel elements inside the shadow DOM
   */
  private createPanelElements(uiContainer: HTMLElement): void {
    this.headerBar = document.createElement('div');
    this.headerBar.className =
      'bg-gray-100 border-b border-gray-200 rounded-t-lg p-3 flex items-center justify-between cursor-move select-none';

    const headerTitle = document.createElement('div');
    headerTitle.className = 'font-semibold text-sm flex items-center text-gray-800';

    headerTitle.append(
      svgFromMarkup(brandMarkSvg(20)),
      element('span', 'ml-2', 'RateThisRepo Analysis')
    );
    this.headerBar.appendChild(headerTitle);

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.className =
      'w-6 h-6 text-lg leading-6 text-center cursor-pointer text-gray-600 bg-gray-100/80 rounded-full transition-all hover:bg-gray-200 hover:text-gray-800';
    closeBtn.setAttribute('aria-label', 'Close panel');

    closeBtn.onclick = () => this.close();

    this.headerBar.appendChild(closeBtn);

    uiContainer.appendChild(this.headerBar);

    // Create content container with separate scrolling
    this.contentContainer = document.createElement('div');
    this.contentContainer.className = 'w-full bg-white p-5 overflow-y-auto box-border';

    this.contentContainer.style.overflowX = 'hidden';
    this.contentContainer.style.pointerEvents = 'auto';
    this.contentContainer.style.height = 'calc(100% - 48px)';
    this.contentContainer.style.maxHeight = 'calc(100vh - 158px)';

    uiContainer.appendChild(this.contentContainer);

    this.scoreDisplay = new ScoreDisplay();
    this.healthIndicators = new HealthIndicators();
    this.detailedMetricsPanel = new DetailedMetricsPanel();
  }

  /** Escape closes the visible panel (see closesPanel) */
  private readonly onKeydown = (event: KeyboardEvent): void => {
    const host = this.ui?.shadowHost;
    if (!host || host.hasAttribute('data-rtr-hidden') || !closesPanel(event, host)) return;
    event.preventDefault();
    this.close();
  };
}

/** "Fork of owner/repo · N commits ahead, M behind", linking to the original */
function forkLine({ aheadBy, behindBy, parent }: ForkInfo): HTMLElement {
  const line = element('div', 'text-sm text-gray-600 -mt-2 mb-4', 'Fork of ');
  const link = element('a', 'text-blue-600 hover:underline', parent);
  link.href = `https://github.com/${parent}`;
  line.appendChild(link);
  if (aheadBy !== null && behindBy !== null) {
    line.append(` · ${formatCount(aheadBy)} commits ahead, ${formatCount(behindBy)} behind`);
  }
  return line;
}

/** Older cached analyses have no metricsExact: REST ones were always estimated */
function isEstimated(result: AnalysisResult): boolean {
  return (
    result.metricsExact === false ||
    (result.metricsExact === undefined && result.metricsSource === 'rest')
  );
}
