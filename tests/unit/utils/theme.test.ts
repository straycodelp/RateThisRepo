import { describe, expect, it } from 'vitest';

import { normalizeThemePreference, readGithubColorMode, resolveTheme } from '@/utils/theme';

describe('normalizeThemePreference', () => {
  it.each(['auto', 'light', 'dark'] as const)('keeps %s', value => {
    expect(normalizeThemePreference(value)).toBe(value);
  });

  it.each([undefined, null, 'blue', 3])('falls back to auto for %s', value => {
    expect(normalizeThemePreference(value)).toBe('auto');
  });
});

describe('resolveTheme', () => {
  it('honours an explicit preference over everything else', () => {
    expect(resolveTheme({ githubColorMode: 'dark', preference: 'light', prefersDark: true })).toBe(
      'light'
    );
    expect(resolveTheme({ githubColorMode: 'light', preference: 'dark', prefersDark: false })).toBe(
      'dark'
    );
  });

  it('follows GitHub when set to auto', () => {
    expect(resolveTheme({ githubColorMode: 'dark', preference: 'auto', prefersDark: false })).toBe(
      'dark'
    );
    expect(resolveTheme({ githubColorMode: 'light', preference: 'auto', prefersDark: true })).toBe(
      'light'
    );
  });

  it('follows the operating system when GitHub is also on auto or unknown', () => {
    expect(resolveTheme({ githubColorMode: 'auto', preference: 'auto', prefersDark: true })).toBe(
      'dark'
    );
    expect(resolveTheme({ githubColorMode: null, preference: 'auto', prefersDark: false })).toBe(
      'light'
    );
  });
});

describe('readGithubColorMode', () => {
  const docWith = (mode: null | string) =>
    ({ documentElement: { getAttribute: () => mode } }) as unknown as Document;

  it('reads data-color-mode from the page', () => {
    expect(readGithubColorMode(docWith('dark'))).toBe('dark');
    expect(readGithubColorMode(docWith('auto'))).toBe('auto');
  });

  it('returns null for missing or unexpected values', () => {
    expect(readGithubColorMode(docWith(null))).toBeNull();
    expect(readGithubColorMode(docWith('sepia'))).toBeNull();
  });
});
