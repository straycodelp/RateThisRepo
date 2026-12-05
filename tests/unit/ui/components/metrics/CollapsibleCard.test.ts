import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CollapsibleCard } from '@/ui/components/metrics/CollapsibleCard';

describe('CollapsibleCard', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const card = (collapsed: boolean) => {
    const content = document.createElement('p');
    content.textContent = 'Body';
    const instance = new CollapsibleCard('Methodology', content, 'info', collapsed);
    const header = instance.getElement().querySelector('button');
    if (!header) throw new Error('header is not a button');
    return { header, instance };
  };

  it('opens and closes from a button, so the keyboard can reach it', () => {
    const { header, instance } = card(true);
    expect(header.getAttribute('type')).toBe('button');
    expect(header.getAttribute('aria-expanded')).toBe('false');

    header.click();
    expect(instance.isCardCollapsed()).toBe(false);
    expect(header.getAttribute('aria-expanded')).toBe('true');
  });

  it('points the button at the content it controls', () => {
    const { header, instance } = card(false);
    const id = header.getAttribute('aria-controls') ?? '';
    const body = instance.getElement().querySelector(`[id="${id}"]`);
    expect(body?.textContent).toBe('Body');
  });

  it('gives each card its own content id', () => {
    expect(card(false).header.getAttribute('aria-controls')).not.toBe(
      card(false).header.getAttribute('aria-controls')
    );
  });
});
