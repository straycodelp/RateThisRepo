import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import { storage } from '#imports';
import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { repoAnalysisItem, StorageService } from '@/services/StorageService';

// Mock the browser storage API items
vi.mock('#imports', () => {
  // Create mock storage items with watch functionality
  const createItem = (key: string) => {
    const watchers = new Set<(value: unknown) => void>();
    let value = key.includes('panelVisible')
      ? false
      : key.includes('hasAnalysisData')
        ? false
        : null;

    return {
      getValue: vi.fn().mockImplementation(() => Promise.resolve(value)),
      key,
      setValue: vi.fn().mockImplementation(newValue => {
        value = newValue;
        // Notify watchers
        watchers.forEach(watcher => watcher(newValue));
        return Promise.resolve();
      }),
      watch: vi.fn().mockImplementation(callback => {
        watchers.add(callback);
        return () => {
          watchers.delete(callback);
        };
      }),
    };
  };

  return {
    storage: {
      defineItem: (key: string) => createItem(key),
      setItems: vi.fn().mockImplementation(items => {
        // Handle setting multiple items
        items.forEach(
          ({ item, value }: { item: ReturnType<typeof createItem>; value: unknown }) => {
            item.setValue(value);
          }
        );
        return Promise.resolve();
      }),
    },
  };
});

// Mock browser.runtime events
const mockRuntimeEvents = {
  onStartup: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  onSuspend: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
};

// Mock config module to avoid console output
vi.mock('@/utils/config', () => ({
  DEBUG_MODE: false,
  debugLog: vi.fn(),
  errorLog: vi.fn(),
}));

// Unwatch functions registered by tests, cleaned up after each test
const registeredUnwatchers: Array<() => void> = [];

describe('StorageService Lifecycle Management', () => {
  beforeEach(() => {
    // Reset mocks and browser API
    vi.clearAllMocks();
    fakeBrowser.reset();

    // Set up fake browser.runtime events
    fakeBrowser.runtime.onStartup =
      mockRuntimeEvents.onStartup as unknown as typeof fakeBrowser.runtime.onStartup;
    fakeBrowser.runtime.onSuspend =
      mockRuntimeEvents.onSuspend as unknown as typeof fakeBrowser.runtime.onSuspend;

    // Clear storage before each test
    fakeBrowser.storage.local.clear();
  });

  afterEach(() => {
    // Clean up any listeners or watchers
    registeredUnwatchers.forEach(unwatch => unwatch());
    registeredUnwatchers.length = 0;
  });

  const mockResult = {
    activityMessage: '',
    categories: [],
    hasCommunity: true,
    hasReadme: true,
    hasWebsite: false,
    hasWiki: false,
    isActive: true,
    isPopular: true,
    isWellDocumented: true,
    isWellMaintained: true,
    metrics: {},
    readmeLength: 500,
    recommendations: [],
    repoName: 'test-repo',
    score: '85',
    strengths: [],
  } as unknown as AnalysisResult;

  describe('Service Worker Termination Handling', () => {
    it('should persist state when service worker terminates', async () => {
      await StorageService.saveAnalysisResult(mockResult);

      const state = await StorageService.getState();

      expect(state).toEqual({ hasAnalysisData: true, repoAnalysis: mockResult });
    });

    it('should not persist panel visibility (it is per tab)', async () => {
      await StorageService.saveAnalysisResult(mockResult);
      const state = await StorageService.getState();
      expect(state).not.toHaveProperty('isPanelVisible');
    });

    it('should keep stored data across service worker lifecycle events', async () => {
      const startupHandler = vi.fn();
      const suspendHandler = vi.fn();
      mockRuntimeEvents.onStartup.addListener(startupHandler);
      mockRuntimeEvents.onSuspend.addListener(suspendHandler);

      await StorageService.saveAnalysisResult(mockResult);

      // Simulate suspension and restart
      suspendHandler();
      startupHandler();

      const state = await StorageService.getState();
      expect(state.hasAnalysisData).toBe(true);
    });
  });

  describe('Storage Watchers', () => {
    it('should properly register and cleanup watchers', async () => {
      const watchCallback = vi.fn();
      const unwatch = StorageService.watchState(watchCallback);
      registeredUnwatchers.push(unwatch);

      await StorageService.saveAnalysisResult(mockResult);

      await vi.waitFor(() =>
        expect(watchCallback).toHaveBeenCalledWith(
          expect.objectContaining({ hasAnalysisData: true })
        )
      );

      watchCallback.mockReset();
      unwatch();

      await StorageService.clearAnalysisData();
      expect(watchCallback).not.toHaveBeenCalled();
    });

    it('should handle multiple watchers independently', async () => {
      const callback1 = vi.fn();
      const callback2 = vi.fn();
      const unwatch1 = StorageService.watchState(callback1);
      const unwatch2 = StorageService.watchState(callback2);
      registeredUnwatchers.push(unwatch1, unwatch2);

      await StorageService.saveAnalysisResult(mockResult);
      await vi.waitFor(() => {
        expect(callback1).toHaveBeenCalled();
        expect(callback2).toHaveBeenCalled();
      });

      callback1.mockReset();
      callback2.mockReset();
      unwatch1();

      await StorageService.clearAnalysisData();
      await vi.waitFor(() => expect(callback2).toHaveBeenCalled());
      expect(callback1).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should return the default state when storage cannot be read', async () => {
      vi.spyOn(repoAnalysisItem, 'getValue').mockRejectedValueOnce(new Error('Storage error'));

      const state = await StorageService.getState();

      expect(state).toEqual({ hasAnalysisData: false, repoAnalysis: null });
    });

    it('should report a clear error when saving fails', async () => {
      vi.spyOn(storage, 'setItems').mockRejectedValueOnce(new Error('Quota exceeded'));

      await expect(StorageService.saveAnalysisResult(mockResult)).rejects.toThrow(
        'Failed to save analysis result: Quota exceeded'
      );
    });
  });

  describe('Storage Quota and Performance', () => {
    it('should handle large analysis results without exceeding storage limits', async () => {
      // Create a large mock result object
      const largeResult = {
        activityMessage: 'Lorem ipsum dolor sit amet',
        categories: [],
        description: 'A very large repository with lots of data',
        hasCommunity: true,
        hasReadme: true,
        hasWebsite: false,
        hasWiki: false,
        isActive: true,
        isPopular: true,
        isWellDocumented: true,
        isWellMaintained: true,
        metrics: {
          forks: 500,
          languages: Object.fromEntries(
            Array.from({ length: 20 }, (_, i) => [`language-${i}`, `${5 - i * 0.25}%`])
          ),
          stars: 1000,
        },
        readmeLength: 500,
        recommendations: Array.from(
          { length: 50 },
          (_, i) => `Recommendation ${i}: Lorem ipsum dolor sit amet`
        ),
        repoName: 'large-repo',
        score: '78.5',
        strengths: Array.from(
          { length: 50 },
          (_, i) => `Strength ${i}: Lorem ipsum dolor sit amet`
        ),
      };

      // Save the large result
      await StorageService.saveAnalysisResult(largeResult as unknown as AnalysisResult);

      // Retrieve the result
      const state = await StorageService.getState();

      // Verify the large result was saved and retrieved correctly
      expect(state.hasAnalysisData).toBe(true);
      expect(state.repoAnalysis?.repoName).toBe('large-repo');
      expect(state.repoAnalysis?.score).toBe('78.5');
    });
  });
});
