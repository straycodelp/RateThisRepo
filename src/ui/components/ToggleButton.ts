import { type ContentScriptContext } from 'wxt/utils/content-script-context';
import {
  createShadowRootUi,
  type ShadowRootContentScriptUi,
} from 'wxt/utils/content-script-ui/shadow-root';

import { brandMarkSvg } from '@/ui/helpers/brand-logo';
import { svgFromMarkup } from '@/ui/helpers/dom';
import { type ToggleButtonMountData } from '@/ui/interfaces/ui-interfaces';
import { ThemeService } from '@/ui/services/ThemeService';
import { BUTTON_CLASSES, combineClasses } from '@/ui/styles/button-animations';
import { debugLog, errorLog, logUIState } from '@/utils/debug';

/**
 * ToggleButton component responsible for the floating action button
 * that toggles the analysis panel
 */
export class ToggleButton {
  private button!: HTMLButtonElement;
  private ctx: ContentScriptContext;
  private themeRoot: HTMLElement | null = null;
  private toggleCallback: () => void;
  private tooltip!: HTMLDivElement;
  private ui: null | ShadowRootContentScriptUi<ToggleButtonMountData> = null;

  /**
   * Create a new toggle button
   * @param toggleCallback Function to call when button is clicked
   * @param ctx ContentScriptContext from WXT, required for proper operation
   */
  constructor(toggleCallback: () => void, ctx: ContentScriptContext) {
    this.toggleCallback = toggleCallback;
    this.ctx = ctx;
    debugLog('ui', 'Creating ToggleButton with shadow DOM and Tailwind CSS');
  }

  /**
   * Initialize the UI components
   * Must be called before mounting the button
   */
  public async initialize(): Promise<void> {
    try {
      this.ui = await createShadowRootUi(this.ctx, {
        anchor: 'body',
        mode: 'open',
        name: 'repo-evaluator-button',
        onMount: (container, shadow, shadowHost) => {
          debugLog('ui', 'Mounting ToggleButton UI in shadow DOM');

          container.classList.add(BUTTON_CLASSES.COMPONENT);
          this.themeRoot = container;
          ThemeService.getInstance().register(container);

          // Positioned by the :host([data-rtr-ui='button']) rule in tailwind.css
          shadowHost.dataset.rtrUi = 'button';

          const buttonContainer = document.createElement('div');
          buttonContainer.className = combineClasses(
            ['group p-[10px] pointer-events-auto'],
            [BUTTON_CLASSES.CONTAINER]
          );

          buttonContainer.style.position = 'absolute';
          buttonContainer.style.bottom = '20px';
          buttonContainer.style.right = '20px';

          this.tooltip = document.createElement('div');
          this.tooltip.className = combineClasses(
            [
              'absolute -top-10 right-0 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-200',
            ],
            [BUTTON_CLASSES.TOOLTIP]
          );
          this.tooltip.textContent = 'Analyze Repository';

          this.button = document.createElement('button');
          this.button.className = combineClasses(
            [
              'w-12 h-12 p-0 rounded-[9px] border-none bg-transparent cursor-pointer',
              'flex items-center justify-center transition-all duration-200',
            ],
            [BUTTON_CLASSES.DEFAULT]
          );

          this.button.replaceChildren(svgFromMarkup(brandMarkSvg(48)));
          this.button.setAttribute('aria-label', 'Analyze Repository');

          // Only add click handler - tooltips use CSS hover instead of JS events
          this.button.addEventListener('click', this.handleClick.bind(this));

          // Prevent wheel events to avoid scrolling the page when hovering over the button
          buttonContainer.addEventListener(
            'wheel',
            e => {
              e.stopPropagation();
              e.preventDefault();
            },
            { passive: false }
          );

          buttonContainer.appendChild(this.tooltip);
          buttonContainer.appendChild(this.button);
          container.appendChild(buttonContainer);

          return {
            button: this.button,
            buttonContainer,
            container,
            tooltip: this.tooltip,
          };
        },
        position: 'inline',
      });

      debugLog('ui', 'ToggleButton UI initialization complete');
    } catch (error) {
      errorLog('ui', 'Error initializing ToggleButton:', error);
      throw error;
    }
  }

  /**
   * Whether the button was mounted and then removed from the page by someone else
   * (e.g. GitHub replacing <body> during a Turbo navigation)
   */
  public isDetached(): boolean {
    return this.ui?.shadowHost?.isConnected === false;
  }

  /**
   * Mount the button to the DOM
   */
  public async mount(): Promise<void> {
    if (!this.ui) {
      await this.initialize();
    }

    try {
      this.ui?.mount();
      debugLog('ui', 'ToggleButton mounted successfully');
      setTimeout(() => logUIState('button-mounted'), 100);
    } catch (error) {
      errorLog('ui', 'Error mounting ToggleButton UI:', error);
      throw error;
    }
  }

  /**
   * Remove the button from the DOM
   */
  public remove(): void {
    if (this.themeRoot) {
      ThemeService.getInstance().unregister(this.themeRoot);
      this.themeRoot = null;
    }
    if (this.ui) {
      debugLog('ui', 'Removing ToggleButton');
      this.ui.remove();
      this.ui = null;
      setTimeout(() => logUIState('button-removed'), 100);
    }
  }

  /**
   * Set whether the button should appear active (panel is open)
   * @param active Whether button should be active
   */
  public setActive(active: boolean): void {
    if (this.button) {
      debugLog('ui', `Setting ToggleButton active state to: ${active}`);

      if (active) {
        this.button.classList.remove(BUTTON_CLASSES.DEFAULT);
        this.button.classList.add(BUTTON_CLASSES.ACTIVE);
      } else {
        this.button.classList.remove(BUTTON_CLASSES.ACTIVE);
        this.button.classList.add(BUTTON_CLASSES.DEFAULT);
      }
      this.button.replaceChildren(svgFromMarkup(brandMarkSvg(48, active)));

      setTimeout(() => logUIState(`button-state-changed-${active ? 'active' : 'inactive'}`), 100);
    }
  }

  /**
   * Handle button click
   */
  private handleClick(): void {
    debugLog('ui', 'ToggleButton clicked');
    if (this.toggleCallback) {
      this.toggleCallback();
    }
  }
}
