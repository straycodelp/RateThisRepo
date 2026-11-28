import { describe, expect, it } from 'vitest';

import { countFromPagedResponse, parseLastPage } from '@/utils/github-pagination';

describe('parseLastPage', () => {
  it('reads the last page number from a Link header', () => {
    const link =
      '<https://api.github.com/repositories/1/commits?since=x&per_page=1&page=2>; rel="next", ' +
      '<https://api.github.com/repositories/1/commits?since=x&per_page=1&page=68>; rel="last"';
    expect(parseLastPage(link)).toBe(68);
  });

  it('ignores the per_page parameter and other relations', () => {
    const link =
      '<https://api.github.com/x?page=1&per_page=1>; rel="prev", <https://api.github.com/x?per_page=1&page=3>; rel="last"';
    expect(parseLastPage(link)).toBe(3);
  });

  it('returns null without a last relation', () => {
    expect(parseLastPage(null)).toBeNull();
    expect(parseLastPage('')).toBeNull();
    expect(parseLastPage('<https://api.github.com/x?page=1>; rel="prev"')).toBeNull();
  });
});

describe('countFromPagedResponse', () => {
  it('uses the last page with one item per page', () => {
    expect(countFromPagedResponse('<https://a/x?per_page=1&page=12>; rel="last"', 1)).toBe(12);
  });

  it('falls back to the items on the only page', () => {
    expect(countFromPagedResponse(null, 0)).toBe(0);
    expect(countFromPagedResponse(null, 1)).toBe(1);
  });
});
