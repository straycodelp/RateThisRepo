import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { type ScoreCategory } from '@/interfaces/analysis.interface';
import { CategoryScoresPanel } from '@/ui/components/metrics/CategoryScoresPanel';

describe('CategoryScoresPanel', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const render = (categories: ScoreCategory[]): HTMLElement => {
    const panel = new CategoryScoresPanel();
    panel.setData(categories);
    return panel.getElement();
  };

  it('shows category scores as whole numbers out of 20', () => {
    const el = render([{ description: '', name: 'Popularity', score: '15.62' }]);
    expect(el.textContent).toContain('16/20');
    expect(el.textContent).not.toContain('15.62');
    const meter = el.querySelector('[role="meter"]');
    expect(meter?.getAttribute('aria-label')).toBe('Popularity');
    expect(meter?.getAttribute('aria-valuenow')).toBe('16');
    expect(meter?.getAttribute('aria-valuemax')).toBe('20');
  });

  it('lists the parts that make up a score', () => {
    const el = render([
      {
        description: '',
        name: 'Maintenance',
        parts: [
          { label: 'Issues closed (90% of 1,000)', max: 8, points: 7.2 },
          { label: 'Pull requests merged (50% of 1,000)', max: 8, points: 4 },
          { label: 'License', max: 4, points: 4 },
        ],
        score: '15.20',
      },
    ]);
    const items = [...el.querySelectorAll('li')].map(li => li.textContent);
    expect(items).toEqual([
      'Issues closed (90% of 1,000): 7/8',
      'Pull requests merged (50% of 1,000): 4/8',
      'License: 4/4',
    ]);
    expect(el.textContent).not.toContain('scaled');
  });

  it('says when unknown parts were left out and the rest scaled to 20', () => {
    const el = render([
      {
        description: '',
        name: 'Activity',
        parts: [{ label: 'Last commit 3 days ago', max: 15, points: 13.7 }],
        score: '18.27',
      },
    ]);
    expect(el.textContent).toContain('Parts without data are left out; the rest is scaled to 20');
  });

  it('shows unmeasurable categories without parts', () => {
    const el = render([{ description: 'Not measurable', name: 'Community', score: 'N/A' }]);
    expect(el.textContent).toContain('Not measurable');
    expect(el.querySelector('li')).toBeNull();
    expect(el.querySelector('[role="meter"]')).toBeNull();
  });
});
