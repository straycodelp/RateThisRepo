/** Status color of a score shown out of `max`: success from 80%, warning from 60% */
export function scoreStatus(shown: number, max: number): 'error' | 'success' | 'warning' {
  const percent = (shown / max) * 100;
  if (percent >= 80) return 'success';
  if (percent >= 60) return 'warning';
  return 'error';
}

/** Set a progress bar's meter semantics (role, range and current value) */
export function setMeter(bar: HTMLElement, label: string, value: number, max: number): void {
  bar.setAttribute('role', 'meter');
  bar.setAttribute('aria-label', label);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(max));
  bar.setAttribute('aria-valuenow', String(value));
}

/**
 * A score as shown to the user: a whole number, or null when it is not a number ('N/A').
 * Scores are computed with decimals; the decimals are not meaningful to a reader.
 */
export function shownScore(score: number | string): null | number {
  const value = typeof score === 'number' ? score : parseFloat(score);
  return Number.isFinite(value) ? Math.round(value) : null;
}
