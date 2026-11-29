import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { StorageService } from '@/services/StorageService';

describe('StorageService', () => {
  beforeEach(() => {
    // Each test starts with a clean storage
    fakeBrowser.storage.local.clear();
  });

  it('should get default state when storage is empty', async () => {
    const state = await StorageService.getState();
    expect(state).toEqual({ hasAnalysisData: false, repoAnalysis: null });
  });

  it('should save and clear analysis data', async () => {
    const result = { repoName: 'o/r', score: '50.00' } as unknown as AnalysisResult;

    await StorageService.saveAnalysisResult(result);
    expect(await StorageService.getState()).toEqual({
      hasAnalysisData: true,
      repoAnalysis: result,
    });

    await StorageService.clearAnalysisData();
    expect(await StorageService.getState()).toEqual({ hasAnalysisData: false, repoAnalysis: null });
  });

  it('should watch for state changes', async () => {
    const mockCallback = vi.fn();
    const unwatch = StorageService.watchState(mockCallback);

    await StorageService.saveAnalysisResult({ repoName: 'o/r' } as unknown as AnalysisResult);

    await vi.waitFor(() => expect(mockCallback).toHaveBeenCalled());
    expect(mockCallback.mock.calls.at(-1)?.[0].hasAnalysisData).toBe(true);

    unwatch();
  });

  it('should remove keys written by older versions', async () => {
    await fakeBrowser.storage.local.set({ hasAnalysisData: true, panelVisible: true });

    await StorageService.removeLegacyData();

    const stored = await fakeBrowser.storage.local.get(null);
    expect(stored).not.toHaveProperty('panelVisible');
    expect(stored).toHaveProperty('hasAnalysisData', true);
  });
});
