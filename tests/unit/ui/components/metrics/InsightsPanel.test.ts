import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { InsightsPanel } from '@/ui/components/metrics/InsightsPanel';

/** A mid-scoring analysis without recommendations: the panel derives its own insights */
const analysis = (maintenanceScore: string): AnalysisResult =>
  ({
    categories: [
      { description: '', name: 'Popularity', score: '18.00' },
      { description: '', name: 'Maintenance', score: maintenanceScore },
    ],
    metrics: { commitFrequency: 10, hasLicense: true, releaseCount: 3 },
    readmeLength: 2000,
    recommendations: [],
    score: '60.00',
    strengths: [],
  }) as unknown as AnalysisResult;

describe('InsightsPanel', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const items = (data: AnalysisResult): string[] => {
    const panel = new InsightsPanel();
    panel.setData(data);
    return [...panel.getElement().querySelectorAll('li')].map(li => li.textContent ?? '');
  };

  it('names the weakest category in plain text, without markup', () => {
    const texts = items(analysis('8.00'));
    const weakest = texts.find(t => t.includes('weakest category'));
    expect(weakest).toBe(
      '📊 Maintenance is the weakest category (8.00/20) and lowers the overall score the most'
    );
    expect(texts.join('')).not.toMatch(/<\/?\w+>/);
  });
});
