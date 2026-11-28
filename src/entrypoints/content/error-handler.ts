import { type ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

import { type ErrorPanelMountData } from '@/ui/interfaces/ui-interfaces';
import { ThemeService } from '@/ui/services/ThemeService';
import { BUTTON_CLASSES } from '@/ui/styles/button-animations';
import { type DEBUG_CONFIG } from '@/utils/config';
import { errorLog, logUIState } from '@/utils/debug';

export interface ErrorOptions {
  autoHideTimeout?: number;
  position?: {
    right?: string;
    top?: string;
  };
}

const DEFAULT_OPTIONS: ErrorOptions = {
  autoHideTimeout: 10000, // 10 seconds
  position: {
    right: '20px',
    top: '20px',
  },
};

/**
 * ErrorHandler - Handles error display and logging with Shadow DOM encapsulation
 */
export class ErrorHandler {
  private static instance: ErrorHandler;
  private ctx!: ContentScriptContext;

  private constructor() {
    // Private constructor to enforce singleton
  }

  /**
   * Get the singleton instance of the ErrorHandler
   */
  public static getInstance(): ErrorHandler {
    if (!ErrorHandler.instance) {
      ErrorHandler.instance = new ErrorHandler();
    }
    return ErrorHandler.instance;
  }

  /**
   * Log and display an error
   */
  public async handleError(
    error: Error,
    context: keyof typeof DEBUG_CONFIG,
    options: ErrorOptions = {}
  ): Promise<void> {
    // Always log the error
    // The Error object already carries the message (and the stack, expandable)
    errorLog(context, error);

    // Log UI state when error occurs
    setTimeout(() => logUIState(`error-occurred-${context}`), 100);

    // Display the error using Shadow DOM
    await this.displayError(error, context, options);
  }

  /**
   * Set the context for the error handler
   */
  public setContext(ctx: ContentScriptContext): void {
    this.ctx = ctx;
  }

  /**
   * Display an error panel using Shadow DOM
   */
  private async displayError(error: Error, context: string, options: ErrorOptions): Promise<void> {
    if (!this.ctx) {
      errorLog('ui', 'ErrorHandler: context not set, cannot display error UI');
      return;
    }

    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

    try {
      // Create overlay for the error panel within Shadow DOM
      const errorUi = await createShadowRootUi<ErrorPanelMountData>(this.ctx, {
        anchor: 'body',
        mode: 'open',
        name: 'repo-evaluator-error',
        onMount: (container, shadow, shadowHost) => {
          // Add component base class
          container.classList.add(BUTTON_CLASSES.COMPONENT);
          ThemeService.getInstance().applyOnce(container);

          // Style the host element directly
          // Positioned by the :host([data-rtr-ui='error']) rule in tailwind.css;
          // custom properties survive WXT's `all: initial` on the host
          shadowHost.dataset.rtrUi = 'error';
          shadowHost.style.setProperty('--rtr-host-top', mergedOptions.position?.top || '20px');
          shadowHost.style.setProperty('--rtr-host-right', mergedOptions.position?.right || '20px');

          // Create error container using Tailwind classes
          const errorContainer = document.createElement('div');
          errorContainer.className = 'bg-white rounded-lg shadow-lg p-5 max-w-sm';
          errorContainer.style.pointerEvents = 'auto'; // Make sure error container captures events

          // Create error title
          const errorTitle = document.createElement('h3');
          errorTitle.className = 'rtr-error font-semibold text-lg mb-3';
          errorTitle.textContent = 'Analysis Error';

          // Create error message
          const errorMessage = document.createElement('p');
          errorMessage.className = 'text-black mb-4';
          errorMessage.textContent = `Failed to analyze repository: ${error.message}`;

          // Create close button
          const closeButton = document.createElement('button');
          closeButton.className =
            'px-4 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300 transition-colors';
          closeButton.textContent = 'Close';

          // Add event listener for close button
          closeButton.addEventListener('click', () => {
            errorUi.remove();
            // Log UI state after error panel is closed
            setTimeout(() => logUIState('error-panel-closed'), 100);
          });

          // Critical: Add wheel event handler to the error container
          errorContainer.addEventListener(
            'wheel',
            e => {
              // Always stop propagation and prevent default for error container
              e.stopPropagation();
              e.preventDefault();
            },
            { passive: false }
          );

          // Assemble the error UI
          errorContainer.appendChild(errorTitle);
          errorContainer.appendChild(errorMessage);
          errorContainer.appendChild(closeButton);
          container.appendChild(errorContainer);

          return {
            closeButton,
            container,
            errorContainer,
            errorMessage,
            errorTitle,
          };
        },
        position: 'inline',
      });

      // Mount the error UI using WXT's mount method
      errorUi.mount();

      // Log UI state after error panel is displayed
      setTimeout(() => logUIState('error-panel-displayed'), 300);

      // Auto-remove after the specified timeout
      if (mergedOptions.autoHideTimeout) {
        setTimeout(() => {
          errorUi.remove();
          // Log UI state after error panel is auto-removed
          setTimeout(() => logUIState('error-panel-auto-removed'), 100);
        }, mergedOptions.autoHideTimeout);
      }
    } catch (uiError) {
      // Fallback to simple error notification if shadow DOM fails
      errorLog('ui', 'Error creating error UI:', uiError);
      errorLog('ui', `Error in ${context}: ${error.message}`);
      // Log UI state after UI creation error
      setTimeout(() => logUIState('error-panel-creation-failed'), 100);
    }
  }
}

// Export the singleton instance
export const errorHandler = ErrorHandler.getInstance();
