import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { HealthIndicators } from '@/ui/components/HealthIndicators';

const analysis = (maintenanceScore: string, isWellMaintained: boolean): AnalysisResult =>
  ({
    activityMessage: 'Last updated 1 days ago',
    categories: [{ description: '', name: 'Maintenance', score: maintenanceScore }],
    hasCommunity: true,
    hasReadme: true,
    hasWebsite: false,
    hasWiki: false,
    isActive: true,
    isPopular: true,
    isWellDocumented: true,
    isWellMaintained,
    metrics: {
      busFactor: 2,
      closedIssues: 8,
      contributors: 5,
      forks: 10,
      issueResolutionRate: '80.00%',
      openIssues: 2,
      stars: 200,
    },
  }) as unknown as AnalysisResult;

describe('HealthIndicators', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const maintenanceRow = (data: AnalysisResult): Element => {
    const indicators = new HealthIndicators();
    indicators.setData(data);
    const row = [...indicators.getElement().querySelectorAll('.border-l-4')].find(el =>
      el.textContent?.includes('Maintenance')
    );
    if (!row) throw new Error('Maintenance indicator not rendered');
    return row;
  };

  it('shows a measured maintenance result as success or failure', () => {
    expect(maintenanceRow(analysis('15.00', true)).className).toContain('border-green-400');
    expect(maintenanceRow(analysis('5.00', false)).className).toContain('border-red-500');
  });

  it('shows an unmeasurable category as neutral, not as a failure', () => {
    const row = maintenanceRow(analysis('N/A', false));

    expect(row.className).toContain('border-gray-400');
    expect(row.className).not.toContain('border-red-500');
    expect(row.textContent).toContain('Not measurable');
  });
});
