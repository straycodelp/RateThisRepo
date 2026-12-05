/**
 * DOM helpers that avoid innerHTML: elements are created as nodes and text is
 * always set with textContent.
 */

/** Create an element with optional classes and text */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * Parse constant SVG markup (bundled with the extension, never page or API data)
 * into an element of the current document
 */
export function svgFromMarkup(markup: string): SVGSVGElement {
  const Parser = document.defaultView?.DOMParser ?? DOMParser;
  const parsed = new Parser().parseFromString(markup.trim(), 'image/svg+xml');
  const root = parsed.documentElement;
  if (root.nodeName !== 'svg' || parsed.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Invalid SVG markup');
  }
  return document.importNode(root, true) as unknown as SVGSVGElement;
}
