/**
 * Handling of a stale content script.
 *
 * When the extension is reloaded or updated, scripts already running in open
 * pages lose their connection to it: every extension API call then throws
 * "Extension context invalidated". Nothing can be fixed from the page, so the
 * user is simply asked to reload it.
 *
 * The notice uses plain DOM and inline styles: extension resources (such as
 * the stylesheet) can no longer be loaded at this point.
 */

export const RELOAD_NOTICE_ID = 'rtr-reload-notice';

const NOTICE_DURATION_MS = 8000;

/** Whether the error means the extension was reloaded or updated under this page */
export function isContextInvalidatedError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('Extension context invalidated');
}

/** Show a short, self-removing notice asking to reload the page */
export function showReloadNotice(doc: Document = document): void {
  if (doc.getElementById(RELOAD_NOTICE_ID)) return;

  const host = doc.createElement('div');
  host.id = RELOAD_NOTICE_ID;
  host.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:2147483647;';

  // Shadow root: GitHub's styles cannot affect the notice
  const shadow = host.attachShadow({ mode: 'open' });
  const box = doc.createElement('div');
  box.setAttribute('role', 'status');
  box.style.cssText = [
    'background:#24292e',
    'color:#ffffff',
    'border-radius:6px',
    'box-shadow:0 4px 12px rgba(0,0,0,0.3)',
    'font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif',
    'max-width:320px',
    'padding:12px 16px',
  ].join(';');
  box.textContent = 'RateThisRepo was updated. Reload this page to keep using it.';
  shadow.appendChild(box);

  doc.body.appendChild(host);
  setTimeout(() => host.remove(), NOTICE_DURATION_MS);
}
