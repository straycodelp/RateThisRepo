import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { vi } from 'vitest';

import { ScoreDisplay } from '@/ui/components/ScoreDisplay';

describe('ScoreDisplay', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const text = (display: ScoreDisplay) => display.getElement().textContent ?? '';

  it('shows the score as a whole number out of 100', () => {
    const display = new ScoreDisplay();
    display.setScore('72.50');
    expect(text(display)).toContain('Quality Score: 73/100');
    expect(text(display)).not.toContain('72.50');
  });

  it('exposes the score bar as a meter to assistive technology', () => {
    const display = new ScoreDisplay();
    display.setScore('79.60');
    const meter = display.getElement().querySelector('[role="meter"]');
    expect(meter?.getAttribute('aria-valuenow')).toBe('80');
    expect(meter?.getAttribute('aria-valuemax')).toBe('100');
    expect(meter?.getAttribute('aria-label')).toBe('Quality score');
    // The color follows the number shown: 80 is a good score
    expect(display.getElement().querySelector('.rtr-bar')?.className).toContain('success');
  });

  it('never invents a score when nothing is measurable', () => {
    const display = new ScoreDisplay();
    display.setScore('N/A');
    expect(text(display)).toContain('Quality Score: not enough data');
    expect(text(display)).not.toMatch(/\d+%/);
  });

  it('explains an inactivity adjustment, and hides it when there is none', () => {
    const display = new ScoreDisplay();
    display.setInactivityNote('Adjusted for inactivity (×0.50): the repository is archived');
    expect(text(display)).toContain('the repository is archived');

    display.setInactivityNote(null);
    expect(text(display)).not.toContain('Adjusted for inactivity');
  });

  it('shows the weights in use only when they are not the default', () => {
    const display = new ScoreDisplay();
    display.setWeighting({ isDefault: false, label: 'Trend watch' });
    expect(text(display)).toContain('Weights: Trend watch');

    display.setWeighting({ isDefault: true, label: 'Balanced' });
    expect(text(display)).not.toContain('Weights:');
  });
});
