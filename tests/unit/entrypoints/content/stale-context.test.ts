import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isContextInvalidatedError,
  RELOAD_NOTICE_ID,
  showReloadNotice,
} from '@/entrypoints/content/stale-context';

describe('isContextInvalidatedError', () => {
  it('recognises the error thrown after the extension is reloaded or updated', () => {
    expect(isContextInvalidatedError(new Error('Extension context invalidated.'))).toBe(true);
  });

  it('ignores other errors and non-errors', () => {
    expect(isContextInvalidatedError(new Error('Repository not found'))).toBe(false);
    expect(isContextInvalidatedError('Extension context invalidated.')).toBe(false);
    expect(isContextInvalidatedError(undefined)).toBe(false);
  });
});

describe('showReloadNotice', () => {
  let doc: Document;

  beforeEach(() => {
    vi.useFakeTimers();
    doc = new JSDOM('<!doctype html><html><body></body></html>').window.document;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const notices = () => doc.querySelectorAll(`#${RELOAD_NOTICE_ID}`);

  it('asks the user to reload the page', () => {
    showReloadNotice(doc);

    expect(notices()).toHaveLength(1);
    const text = notices()[0]?.shadowRoot?.textContent ?? '';
    expect(text).toContain('RateThisRepo was updated');
    expect(text).toContain('Reload this page');
  });

  it('shows a single notice even when called repeatedly', () => {
    showReloadNotice(doc);
    showReloadNotice(doc);
    expect(notices()).toHaveLength(1);
  });

  it('removes itself after a while', () => {
    showReloadNotice(doc);
    vi.advanceTimersByTime(10_000);
    expect(notices()).toHaveLength(0);
  });
});
