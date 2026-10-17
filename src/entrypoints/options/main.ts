import { StorageService } from '@/services/StorageService';
import { applyPageTheme } from '@/ui/helpers/page-theme';
import { ACTIONS } from '@/utils/constants';
import { errorLog } from '@/utils/debug';
import { maskToken, validateGithubToken } from '@/utils/github-token';
import { normalizeThemePreference } from '@/utils/theme';

import { WeightsEditor } from './weights-editor';

const STATUS_TIMEOUT_MS = 3000;

// Elements
const showFloatingButtonToggle = document.getElementById(
  'show-floating-button'
) as HTMLInputElement;
const tokenInput = document.getElementById('github-token') as HTMLInputElement;
const tokenStatus = document.getElementById('token-status') as HTMLSpanElement;
const removeTokenButton = document.getElementById('remove-token-button') as HTMLButtonElement;
const clearCacheButton = document.getElementById('clear-cache-button') as HTMLButtonElement;
const saveButton = document.getElementById('save-button') as HTMLButtonElement;
const statusElement = document.getElementById('status') as HTMLDivElement;
const themeSelect = document.getElementById('theme') as HTMLSelectElement;
const weightsEditor = new WeightsEditor(
  document.getElementById('weight-preset') as HTMLSelectElement,
  document.getElementById('weights-grid') as HTMLElement,
  document.getElementById('preset-description') as HTMLElement
);

let statusTimer: ReturnType<typeof setTimeout> | undefined;

saveButton.addEventListener('click', () => void saveOptions());
removeTokenButton.addEventListener('click', () => void removeToken());
clearCacheButton.addEventListener('click', () => void clearCache());
// Preview the theme immediately; it is persisted on save
themeSelect.addEventListener('change', () =>
  applyPageTheme(normalizeThemePreference(themeSelect.value))
);

void loadOptions();

/**
 * Remove all cached analyses
 */
async function clearCache(): Promise<void> {
  try {
    await StorageService.clearAnalysisCache();
    showStatus('Cache cleared.', 'success');
  } catch (error) {
    errorLog('storage', 'Error clearing cache:', error);
    showStatus('Could not clear the cache. Please try again.', 'error');
  }
}

/**
 * Load options from storage
 */
async function loadOptions(): Promise<void> {
  try {
    const [options, token] = await Promise.all([
      StorageService.getOptions(),
      StorageService.getGithubToken(),
    ]);
    showFloatingButtonToggle.checked = options.showFloatingButton;
    weightsEditor.setWeights(options.scoreWeights);
    themeSelect.value = options.theme;
    applyPageTheme(options.theme);
    renderTokenStatus(token);
  } catch (error) {
    errorLog('storage', 'Error loading options:', error);
    showStatus('Could not load your options.', 'error');
  }
}

/**
 * Notify all GitHub tabs about options changes
 */
async function notifyTabsAboutOptions(): Promise<void> {
  const tabs = await browser.tabs.query({ url: '*://github.com/*' });
  await Promise.all(
    tabs
      .filter(tab => tab.id !== undefined)
      .map(tab =>
        browser.tabs
          .sendMessage(tab.id as number, { action: ACTIONS.OPTIONS_UPDATED })
          .catch(() => {
            // Tabs without the content script (e.g. not yet loaded) can be ignored
          })
      )
  );
}

/**
 * Remove the saved token
 */
async function removeToken(): Promise<void> {
  try {
    await StorageService.setGithubToken(null);
    tokenInput.value = '';
    renderTokenStatus(null);
    showStatus('Token removed.', 'success');
  } catch (error) {
    errorLog('storage', 'Error removing token:', error);
    showStatus('Could not remove the token. Please try again.', 'error');
  }
}

/**
 * Show which token is saved, without ever displaying it in full
 */
function renderTokenStatus(token: null | string): void {
  tokenStatus.textContent = token ? `Saved token: ${maskToken(token)}` : 'No token saved';
  removeTokenButton.disabled = token === null;
}

/**
 * Save options to storage.
 * The token field is only applied when the user typed something,
 * so an empty field keeps the saved token.
 */
async function saveOptions(): Promise<void> {
  const tokenValue = tokenInput.value;
  const validation = tokenValue.trim() === '' ? null : validateGithubToken(tokenValue);

  if (validation && !validation.ok) {
    showStatus(validation.error, 'error');
    tokenInput.focus();
    return;
  }

  try {
    await StorageService.updateOptions({
      scoreWeights: weightsEditor.getWeights(),
      showFloatingButton: showFloatingButtonToggle.checked,
      theme: normalizeThemePreference(themeSelect.value),
    });

    if (validation?.ok && validation.token) {
      await StorageService.setGithubToken(validation.token);
      tokenInput.value = '';
      renderTokenStatus(validation.token);
    }

    await notifyTabsAboutOptions();
    showStatus('Options saved successfully!', 'success');
  } catch (error) {
    errorLog('storage', 'Error saving options:', error);
    showStatus('Could not save your options. Please try again.', 'error');
  }
}

function showStatus(message: string, kind: 'error' | 'success'): void {
  statusElement.textContent = message;
  statusElement.className = `status ${kind}`;
  statusElement.style.display = 'block';

  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusElement.style.display = 'none';
  }, STATUS_TIMEOUT_MS);
}
