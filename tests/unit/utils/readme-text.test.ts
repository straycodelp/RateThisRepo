import { describe, expect, it } from 'vitest';

import { countReadmeWords, isDocumentationSite } from '@/utils/readme-text';

describe('countReadmeWords', () => {
  it('counts prose and leaves out badges, images, code, HTML and URLs', () => {
    const readme = [
      '# My Library',
      '[![build](https://img.shields.io/x.svg)](https://ci.example.com) ![logo](logo.png)',
      '<p align="center"><img src="banner.png"></p>',
      'A small library that parses dates. See [the docs](https://docs.example.com).',
      '```js',
      'const parse = require("my-library");',
      '```',
      'Visit https://example.com for more.',
    ].join('\n');
    // My Library, small library that parses dates, See the docs, Visit for more ("A" is too short)
    expect(countReadmeWords(readme)).toBe(13);
  });

  it('counts letters of any language and ignores single letters and numbers', () => {
    expect(countReadmeWords('Libreria per città e paesi: v2 a 3')).toBe(4);
  });

  it('returns zero for an empty README', () => {
    expect(countReadmeWords('')).toBe(0);
  });
});

describe('isDocumentationSite', () => {
  it('accepts external sites, with or without scheme', () => {
    expect(isDocumentationSite('https://vite.dev')).toBe(true);
    expect(isDocumentationSite('docs.example.com')).toBe(true);
  });

  it('rejects empty homepages and pages on GitHub itself', () => {
    expect(isDocumentationSite('')).toBe(false);
    expect(isDocumentationSite(null)).toBe(false);
    expect(isDocumentationSite('https://github.com/jonschlinkert')).toBe(false);
    expect(isDocumentationSite('https://www.github.com/owner/repo#readme')).toBe(false);
  });

  it('accepts GitHub Pages sites', () => {
    expect(isDocumentationSite('https://owner.github.io/repo')).toBe(true);
  });
});
