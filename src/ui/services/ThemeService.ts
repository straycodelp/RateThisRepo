import { debugLog } from '@/utils/debug';
import {
  DARK_THEME_CLASS,
  readGithubColorMode,
  type ResolvedTheme,
  resolveTheme,
  type ThemePreference,
} from '@/utils/theme';

interface ThemeServiceDeps {
  doc: Document;
  /** Returns null where matchMedia is unavailable */
  matchMedia: (query: string) => MediaQueryList | null;
}

const defaultMatchMedia = (query: string): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : null;

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Keeps the injected UI in sync with the theme:
 * user preference → GitHub's color mode → operating system preference.
 *
 * Components register their shadow-root container; the service toggles the
 * dark-theme class on every registered root whenever the resolved theme changes.
 */
export class ThemeService {
  private static instance: null | ThemeService = null;
  private readonly deps: ThemeServiceDeps;
  private mediaQuery: MediaQueryList | null = null;
  private observer: MutationObserver | null = null;
  private preference: ThemePreference = 'auto';
  private readonly roots = new Set<HTMLElement>();

  constructor(deps?: Partial<ThemeServiceDeps>) {
    this.deps = {
      doc: deps?.doc ?? document,
      matchMedia: deps?.matchMedia ?? defaultMatchMedia,
    };
  }

  /** Shared instance for the content script */
  public static getInstance(): ThemeService {
    if (!ThemeService.instance) {
      ThemeService.instance = new ThemeService();
    }
    return ThemeService.instance;
  }

  /** Apply the current theme once, for short-lived UI that is not tracked */
  public applyOnce(root: HTMLElement): void {
    this.apply(root, this.getTheme());
  }

  /** Stop observing the page and the system preference */
  public destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.mediaQuery?.removeEventListener('change', this.handleSystemChange);
    this.mediaQuery = null;
  }

  /** The theme currently in effect */
  public getTheme(): ResolvedTheme {
    return resolveTheme({
      githubColorMode: readGithubColorMode(this.deps.doc),
      preference: this.preference,
      prefersDark: (this.mediaQuery ?? this.deps.matchMedia(DARK_QUERY))?.matches ?? false,
    });
  }

  /** Start applying the theme to a UI root */
  public register(root: HTMLElement): void {
    this.roots.add(root);
    this.apply(root, this.getTheme());
  }

  /** Change the user preference (from the options) */
  public setPreference(preference: ThemePreference): void {
    this.preference = preference;
    this.applyToAll();
  }

  /** Begin watching GitHub's color mode and the system preference */
  public start(): void {
    if (this.observer) return;

    this.observer = new MutationObserver(() => this.applyToAll());
    this.observer.observe(this.deps.doc.documentElement, {
      attributeFilter: ['data-color-mode'],
      attributes: true,
    });

    this.mediaQuery = this.deps.matchMedia(DARK_QUERY);
    this.mediaQuery?.addEventListener('change', this.handleSystemChange);
  }

  /** Stop applying the theme to a UI root (e.g. when it is removed) */
  public unregister(root: HTMLElement): void {
    this.roots.delete(root);
  }

  private apply(root: HTMLElement, theme: ResolvedTheme): void {
    root.classList.toggle(DARK_THEME_CLASS, theme === 'dark');
  }

  private applyToAll(): void {
    const theme = this.getTheme();
    debugLog('ui', `Applying ${theme} theme to ${this.roots.size} UI roots`);
    this.roots.forEach(root => this.apply(root, theme));
  }

  private readonly handleSystemChange = () => this.applyToAll();
}
