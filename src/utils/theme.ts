/**
 * Theme resolution shared by the injected UI, the popup and the options page.
 */

export type GithubColorMode = 'auto' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';
export type ThemePreference = 'auto' | 'dark' | 'light';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['auto', 'light', 'dark'];

/** Class applied to the UI root to switch to the dark palette */
export const DARK_THEME_CLASS = 'rtr-dark';

export interface ThemeContext {
  /** GitHub's own color mode, when running on a GitHub page */
  githubColorMode: GithubColorMode | null;
  preference: ThemePreference;
  /** Whether the operating system prefers a dark color scheme */
  prefersDark: boolean;
}

/** Validate a stored preference; anything unexpected means "auto" */
export function normalizeThemePreference(value: unknown): ThemePreference {
  return THEME_PREFERENCES.includes(value as ThemePreference) ? (value as ThemePreference) : 'auto';
}

/** Read GitHub's color mode from the page (`<html data-color-mode="…">`) */
export function readGithubColorMode(doc: Document): GithubColorMode | null {
  const mode = doc.documentElement.getAttribute('data-color-mode');
  return mode === 'auto' || mode === 'dark' || mode === 'light' ? mode : null;
}

/**
 * Decide which theme to show:
 * explicit preference → GitHub's color mode → operating system preference
 */
export function resolveTheme({
  githubColorMode,
  preference,
  prefersDark,
}: ThemeContext): ResolvedTheme {
  if (preference !== 'auto') return preference;
  if (githubColorMode === 'dark' || githubColorMode === 'light') return githubColorMode;
  return prefersDark ? 'dark' : 'light';
}

/** Whether the operating system currently prefers dark mode */
export function systemPrefersDark(win: Window = window): boolean {
  return win.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}
