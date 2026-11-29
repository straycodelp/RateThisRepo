/**
 * Inactivity adjustment of the total score.
 *
 * Community and maintenance describe a repository's whole history, so a project
 * abandoned for years kept a high score. The total is therefore scaled down when
 * no code has been pushed for a long time, and for archived repositories.
 *
 * Calibrated on 16 real repositories (healthy, slowly maintained, "finished"
 * stable libraries, abandoned, archived): the stablest finished library had
 * 191 days without a push, the most recent abandoned one 776. With no penalty
 * for the first year and a linear decrease to ×0.5 at two years, abandoned and
 * archived projects score ~34–38 while living projects keep 70+.
 */

/** Days without a push before the score starts to decrease */
export const INACTIVITY_GRACE_DAYS = 365;
/** Days without a push at which the minimum factor is reached */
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
 * @param daysSinceLastPush Days since code was last pushed
 * @param archived Whether the repository is archived (read-only)
 */
export function inactivityFactor(daysSinceLastPush: number, archived: boolean): number {
  if (archived) return INACTIVITY_MIN_FACTOR;
  if (!Number.isFinite(daysSinceLastPush) || daysSinceLastPush <= INACTIVITY_GRACE_DAYS) return 1;

  const progress =
    (daysSinceLastPush - INACTIVITY_GRACE_DAYS) / (INACTIVITY_FULL_DAYS - INACTIVITY_GRACE_DAYS);
  return Math.max(INACTIVITY_MIN_FACTOR, 1 - (1 - INACTIVITY_MIN_FACTOR) * progress);
}
