import { debugLog, errorLog, logUIState } from '@/utils/debug';

import { initializer } from './content/modules';

import '@/assets/tailwind.css';

/**
 * Content script entry point
 * - Runs on all GitHub pages, activates only on repository pages
 * - Delegates to dedicated modules for specific functionality
 * - Provides clean teardown when script is invalidated
 */
export default defineContentScript({
  cssInjectionMode: 'ui',
  async main(ctx) {
    try {
      debugLog('lifecycle', 'Content script loaded', {
        ctxExists: !!ctx,
        url: window.location.href,
      });

      if (!ctx) {
        throw new Error('ContentScriptContext is undefined');
      }

      debugLog('lifecycle', 'Setting context and initializing extension');
      initializer.setContext(ctx);

      // Wait a moment to ensure DOM is fully loaded
      await new Promise(resolve => setTimeout(resolve, 50));

      await initializer.initialize().catch(error => {
        errorLog('lifecycle', 'Initialization error:', error);
        throw error;
      });

      setTimeout(logUIState, 500);

      return () => {
        debugLog('lifecycle', 'Content script cleanup triggered');
        try {
          initializer.cleanup();
        } catch (error) {
          errorLog('lifecycle', 'Error during cleanup:', error);
        }
      };
    } catch (error) {
      errorLog('lifecycle', 'Content script main error:', error);

      return () => {
        try {
          initializer.cleanup();
        } catch (cleanupError) {
          errorLog('lifecycle', 'Error during cleanup after main failure:', cleanupError);
        }
      };
    }
  },

  // All GitHub pages: navigation between pages happens without reloads,
  // so the script must already be running when the user reaches a repository
  matches: ['https://github.com/*'],
});
