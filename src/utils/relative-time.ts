const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const plural = (value: number, unit: string): string =>
  `${value} ${unit}${value === 1 ? '' : 's'} ago`;

/**
 * Human-readable elapsed time ("5 minutes ago")
 * @returns The formatted string, or null if the date is missing or invalid
 */
export function formatRelativeTime(
  iso: string | undefined,
  now: number = Date.now()
): null | string {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return null;

  const elapsed = Math.max(0, now - time);
  if (elapsed < MINUTE_MS) return 'just now';
  if (elapsed < HOUR_MS) return plural(Math.floor(elapsed / MINUTE_MS), 'minute');
  if (elapsed < DAY_MS) return plural(Math.floor(elapsed / HOUR_MS), 'hour');
  return plural(Math.floor(elapsed / DAY_MS), 'day');
}
