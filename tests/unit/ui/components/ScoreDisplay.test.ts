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

  it('shows the score out of 100', () => {
    const display = new ScoreDisplay();
    display.setScore('72.50');
    expect(text(display)).toContain('Quality Score: 72.50/100');
    expect(text(display)).toContain('73%');
  });

  it('never invents a score when nothing is measurable', () => {
    const display = new ScoreDisplay();
    display.setScore('N/A');
    expect(text(display)).toContain('Quality Score: not enough data');
    expect(text(display)).not.toMatch(/\d+%/);
  });

  it('shows the weights in use only when they are not the default', () => {
    const display = new ScoreDisplay();
    display.setWeighting({ isDefault: false, label: 'Trend watch' });
    expect(text(display)).toContain('Weights: Trend watch');

    display.setWeighting({ isDefault: true, label: 'Balanced' });
    expect(text(display)).not.toContain('Weights:');
  });
});
