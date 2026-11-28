import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeService } from '@/ui/services/ThemeService';
import { DARK_THEME_CLASS } from '@/utils/theme';

/** Minimal controllable matchMedia */
const createMediaQuery = (matches: boolean) => {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  return {
    addEventListener: (_: string, cb: (event: { matches: boolean }) => void) => listeners.add(cb),
    change(next: boolean) {
      this.matches = next;
      listeners.forEach(cb => cb({ matches: next }));
    },
    matches,
    removeEventListener: (_: string, cb: (event: { matches: boolean }) => void) =>
      listeners.delete(cb),
  };
};

describe('ThemeService', () => {
  let dom: JSDOM;
  let media: ReturnType<typeof createMediaQuery>;
  let service: ThemeService;

  const isDark = (el: HTMLElement) => el.classList.contains(DARK_THEME_CLASS);
  const flushMutations = () => new Promise(resolve => setTimeout(resolve, 0));

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html data-color-mode="light"><body></body></html>');
    media = createMediaQuery(false);
    vi.stubGlobal('document', dom.window.document);
    vi.stubGlobal('MutationObserver', dom.window.MutationObserver);
    service = new ThemeService({
      doc: dom.window.document,
      matchMedia: () => media as unknown as MediaQueryList,
    });
  });

  afterEach(() => {
    service.destroy();
    vi.unstubAllGlobals();
  });

  const newRoot = () => dom.window.document.createElement('div');

  it('applies the current theme to registered roots', () => {
    service.setPreference('dark');
    const root = newRoot();
    service.register(root);
    expect(isDark(root)).toBe(true);
  });

  it('updates every registered root when the preference changes', () => {
    const a = newRoot();
    const b = newRoot();
    service.register(a);
    service.register(b);

    service.setPreference('dark');
    expect([isDark(a), isDark(b)]).toEqual([true, true]);

    service.setPreference('light');
    expect([isDark(a), isDark(b)]).toEqual([false, false]);
  });

  it('follows GitHub color mode changes when set to auto', async () => {
    service.start();
    const root = newRoot();
    service.register(root);
    expect(isDark(root)).toBe(false);

    dom.window.document.documentElement.setAttribute('data-color-mode', 'dark');
    await flushMutations();
    expect(isDark(root)).toBe(true);
  });

  it('follows the system preference when GitHub is on auto', () => {
    dom.window.document.documentElement.setAttribute('data-color-mode', 'auto');
    service.start();
    const root = newRoot();
    service.register(root);
    expect(isDark(root)).toBe(false);

    media.change(true);
    expect(isDark(root)).toBe(true);
  });

  it('stops updating unregistered roots', () => {
    const root = newRoot();
    service.register(root);
    service.unregister(root);
    service.setPreference('dark');
    expect(isDark(root)).toBe(false);
  });

  it('stops observing after destroy', async () => {
    service.start();
    const root = newRoot();
    service.register(root);
    service.destroy();

    dom.window.document.documentElement.setAttribute('data-color-mode', 'dark');
    media.change(true);
    await flushMutations();
    expect(isDark(root)).toBe(false);
  });
});
