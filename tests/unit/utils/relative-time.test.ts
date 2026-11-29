import { describe, expect, it } from 'vitest';

import { formatRelativeTime } from '@/utils/relative-time';

const NOW = new Date('2025-06-01T12:00:00Z').getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;

describe('formatRelativeTime', () => {
  it.each([
    [ago(10_000), 'just now'],
    [ago(MIN), '1 minute ago'],
    [ago(5 * MIN), '5 minutes ago'],
    [ago(60 * MIN), '1 hour ago'],
    [ago(3 * 60 * MIN), '3 hours ago'],
    [ago(26 * 60 * MIN), '1 day ago'],
    [ago(3 * 24 * 60 * MIN), '3 days ago'],
  ])('formats %s as "%s"', (iso, expected) => {
    expect(formatRelativeTime(iso, NOW)).toBe(expected);
  });

  it('treats future dates as "just now"', () => {
    expect(formatRelativeTime(new Date(NOW + 5 * MIN).toISOString(), NOW)).toBe('just now');
  });

  it('returns null for invalid input', () => {
    expect(formatRelativeTime('not a date', NOW)).toBeNull();
    expect(formatRelativeTime(undefined, NOW)).toBeNull();
  });
});
