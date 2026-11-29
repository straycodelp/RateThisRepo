/**
 * Inactivity adjustment of the total score.
 *
 * Community and maintenance describe a repository's whole history, so the
 * total is scaled down after a long time without commits, and for archived
 * repositories. Thresholds from real repositories: finished libraries stay
 * under a year without commits, abandoned ones exceed two.
 */

/** Days without commits before the score starts to decrease */
export const INACTIVITY_GRACE_DAYS = 365;
/** Days without commits at which the minimum factor is reached */
export const INACTIVITY_FULL_DAYS = 730;
/** Minimum factor, also applied to archived repositories */
export const INACTIVITY_MIN_FACTOR = 0.5;

const DAYS_PER_MONTH = 30.4;

/**
 * User-facing explanation of the adjustment
 * @returns The explanation, or null when the score is not adjusted
 */
export function describeInactivity(
  factor: number,
  daysSinceLastPush: number,
  archived: boolean
): null | string {
  if (!(factor < 1)) return null;
  const prefix = `Adjusted for inactivity (×${factor.toFixed(2)})`;
  if (archived) return `${prefix}: the repository is archived`;

  const months = Math.floor(daysSinceLastPush / DAYS_PER_MONTH);
  const period = months >= 24 ? `${Math.floor(months / 12)} years` : `${months} months`;
  return `${prefix}: no code changes for ${period}`;
}

/**
 * Factor (between INACTIVITY_MIN_FACTOR and 1) applied to the total score
 * @param daysSinceLastPush Days since the latest commit on the default branch
 * @param archived Whether the repository is archived (read-only)
 */
export function inactivityFactor(daysSinceLastPush: number, archived: boolean): number {
  if (archived) return INACTIVITY_MIN_FACTOR;
  if (!Number.isFinite(daysSinceLastPush) || daysSinceLastPush <= INACTIVITY_GRACE_DAYS) return 1;

  const progress =
    (daysSinceLastPush - INACTIVITY_GRACE_DAYS) / (INACTIVITY_FULL_DAYS - INACTIVITY_GRACE_DAYS);
  return Math.max(INACTIVITY_MIN_FACTOR, 1 - (1 - INACTIVITY_MIN_FACTOR) * progress);
}
