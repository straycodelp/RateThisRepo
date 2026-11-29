import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import { DEFAULT_OPTIONS, StorageService } from '@/services/StorageService';
import { DEFAULT_WEIGHTS, WEIGHT_PRESETS } from '@/utils/score-weights';

describe('StorageService - options', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('returns the defaults when nothing is stored', async () => {
    await expect(StorageService.getOptions()).resolves.toEqual(DEFAULT_OPTIONS);
  });

  it('saves weights and theme in synced storage', async () => {
    await StorageService.updateOptions({
      scoreWeights: WEIGHT_PRESETS.dependency.weights,
      theme: 'dark',
    });

    const options = await StorageService.getOptions();
    expect(options.scoreWeights).toEqual(WEIGHT_PRESETS.dependency.weights);
    expect(options.theme).toBe('dark');
    expect(options.showFloatingButton).toBe(true);

    const sync = await fakeBrowser.storage.sync.get(['scoreWeights', 'theme']);
    expect(sync.theme).toBe('dark');
  });

  it('validates values before saving them', async () => {
    await StorageService.updateOptions({
      scoreWeights: { ...DEFAULT_WEIGHTS, activity: 99 },
    });
    expect((await StorageService.getOptions()).scoreWeights.activity).toBe(5);
  });

  it('sanitises invalid values written by other versions', async () => {
    await fakeBrowser.storage.sync.set({ scoreWeights: 'broken', theme: 'neon' });

    const options = await StorageService.getOptions();
    expect(options.scoreWeights).toEqual(DEFAULT_WEIGHTS);
    expect(options.theme).toBe('auto');
  });

  it('notifies watchers with the full set of options', async () => {
    const callback = vi.fn();
    const unwatch = StorageService.watchOptions(callback);

    await StorageService.updateOptions({ theme: 'light' });
    await vi.waitFor(() => expect(callback).toHaveBeenCalled());

    expect(callback).toHaveBeenLastCalledWith({ ...DEFAULT_OPTIONS, theme: 'light' });
    unwatch();
  });
});
