import {
  type ResolvedTheme,
  resolveTheme,
  systemPrefersDark,
  type ThemePreference,
} from '@/utils/theme';

/**
 * Theme for extension pages (popup, options): sets `data-theme` on <html>,
 * which the page stylesheets use to switch palette. In "auto" mode the
 * page follows the operating system and updates when it changes.
 */

const DARK_QUERY = '(prefers-color-scheme: dark)';

let currentPreference: ThemePreference = 'auto';
let listening = false;

/** Apply a theme preference to the current extension page */
export function applyPageTheme(preference: ThemePreference): ResolvedTheme {
  currentPreference = preference;
  const theme = resolveTheme({
    githubColorMode: null,
    preference,
    prefersDark: systemPrefersDark(),
  });
  document.documentElement.dataset.theme = theme;
  listenToSystemChanges();
  return theme;
}

function listenToSystemChanges(): void {
  if (listening || typeof window.matchMedia !== 'function') return;
  listening = true;
  window.matchMedia(DARK_QUERY).addEventListener('change', () => {
    if (currentPreference === 'auto') applyPageTheme('auto');
  });
}
