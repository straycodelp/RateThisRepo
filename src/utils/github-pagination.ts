/**
 * Helpers for GitHub's Link-header pagination.
 *
 * Requesting a list with `per_page=1` makes the number of the last page equal
 * to the number of items: an exact count with a single request.
 */

/**
 * Total item count of a list requested with `per_page=1`
 * @param linkHeader The response Link header
 * @param itemsOnPage Items returned in this response (0 or 1)
 */
export function countFromPagedResponse(linkHeader: null | string, itemsOnPage: number): number {
  return parseLastPage(linkHeader) ?? itemsOnPage;
}

/** Page number of the `rel="last"` link, or null when there is none */
export function parseLastPage(linkHeader: null | string): null | number {
  if (!linkHeader) return null;

  for (const part of linkHeader.split(',')) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="last"/);
    if (!match) continue;
    const page = new URL(match[1]).searchParams.get('page');
    const parsed = page === null ? NaN : parseInt(page, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
