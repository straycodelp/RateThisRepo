import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { closesPanel } from '@/ui/helpers/escape-close';

describe('closesPanel', () => {
  let window: JSDOM['window'];
  let host: HTMLElement;
  let input: HTMLInputElement;

  beforeAll(() => {
    ({ window } = new JSDOM(
      '<!doctype html><html><body><input><div id="host"></div></body></html>'
    ));
    vi.stubGlobal('document', window.document);
    host = window.document.getElementById('host') as HTMLElement;
    input = window.document.querySelector('input') as HTMLInputElement;
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const press = (target: EventTarget, key = 'Escape'): KeyboardEvent => {
    let received: KeyboardEvent | undefined;
    const listener = (event: Event) => {
      received = event as KeyboardEvent;
    };
    window.document.addEventListener('keydown', listener);
    target.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, key }));
    window.document.removeEventListener('keydown', listener);
    if (!received) throw new Error('no event');
    return received;
  };

  it('closes on Escape from inside the panel', () => {
    expect(closesPanel(press(host), host)).toBe(true);
  });

  it('closes on Escape when nothing on the page has the focus', () => {
    (window.document.activeElement as HTMLElement | null)?.blur();
    expect(closesPanel(press(window.document.body), host)).toBe(true);
  });

  it('leaves Escape to the page while one of its fields or dialogs has the focus', () => {
    input.focus();
    expect(closesPanel(press(input), host)).toBe(false);
    input.blur();
  });

  it('ignores other keys', () => {
    expect(closesPanel(press(host, 'Enter'), host)).toBe(false);
  });
});
