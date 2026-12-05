import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { element, svgFromMarkup } from '@/ui/helpers/dom';

describe('dom helpers', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('creates elements with classes and text, never parsing the text as markup', () => {
    const el = element('span', 'ml-2', '<b>not markup</b>');
    expect(el.tagName).toBe('SPAN');
    expect(el.className).toBe('ml-2');
    expect(el.textContent).toBe('<b>not markup</b>');
    expect(el.children).toHaveLength(0);
  });

  it('parses SVG markup into an element owned by the document', () => {
    const svg = svgFromMarkup(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><path d="M0 0"/></svg>'
    );
    expect(svg.nodeName).toBe('svg');
    expect(svg.ownerDocument).toBe(document);
    expect(svg.getAttribute('width')).toBe('20');
    expect(svg.querySelector('path')).not.toBeNull();
  });

  it('rejects markup that is not a well-formed SVG', () => {
    expect(() => svgFromMarkup('<div>no</div>')).toThrow('Invalid SVG markup');
    expect(() => svgFromMarkup('<svg xmlns="http://www.w3.org/2000/svg"><path></svg>')).toThrow();
  });
});
