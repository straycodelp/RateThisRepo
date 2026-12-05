/**
 * Measures of a README's substance and of a project's documentation site.
 * Byte size overstates READMEs made of badges and links (vitejs/vite: 3.3 KB but
 * 131 words), so the words of prose are counted instead.
 */

const PATTERNS: Array<[RegExp, string]> = [
  [/```[\s\S]*?```/g, ' '], // fenced code blocks
  [/<!--[\s\S]*?-->/g, ' '], // HTML comments
  [/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' '], // linked badges
  [/!\[[^\]]*\]\([^)]*\)/g, ' '], // images and badges
  [/<[^>]+>/g, ' '], // HTML tags
  [/\[([^\]]*)\]\([^)]*\)/g, '$1'], // links: keep their text
  [/https?:\/\/\S+/g, ' '], // bare URLs
];

/** Number of words of prose in a Markdown README (code, badges, HTML and URLs left out) */
export function countReadmeWords(markdown: string): number {
  const prose = PATTERNS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    markdown
  );
  return prose.match(/[\p{L}]{2,}/gu)?.length ?? 0;
}

/**
 * Whether a homepage is a documentation site: a link to a page on GitHub itself
 * (often the owner's profile) is not one
 */
export function isDocumentationSite(homepage: null | string | undefined): boolean {
  const url = (homepage ?? '').trim();
  if (url === '') return false;
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase();
    return host !== 'github.com' && host !== 'www.github.com';
  } catch {
    return false;
  }
}
