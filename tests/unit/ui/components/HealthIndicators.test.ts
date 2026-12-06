import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { HealthIndicators } from '@/ui/components/HealthIndicators';

const analysis = (
  maintenanceScore: string,
  isWellMaintained: boolean,
  overrides: Partial<AnalysisResult> = {},
  metrics: Partial<AnalysisResult['metrics']> = {}
): AnalysisResult =>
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
      prMergeRate: '60.00%',
      stars: 200,
      ...metrics,
    },
    readmeLength: 1000,
    ...overrides,
  }) as unknown as AnalysisResult;

describe('HealthIndicators', () => {
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const row = (data: AnalysisResult, name: string): Element => {
    const indicators = new HealthIndicators();
    indicators.setData(data);
    const found = [...indicators.getElement().querySelectorAll('.border-l-4')].find(el =>
      el.textContent?.includes(`${name}:`)
    );
    if (!found) throw new Error(`${name} indicator not rendered`);
    return found;
  };
  /** Visible text of a row, without its tooltip */
  const value = (el: Element): string => el.querySelector('.ml-1')?.textContent ?? '';

  it('states each verdict in words for screen readers', () => {
    const verdict = (el: Element): string => el.querySelector('.sr-only')?.textContent ?? '';
    expect(verdict(row(analysis('15.00', true), 'Maintenance'))).toBe('Good');
    expect(verdict(row(analysis('5.00', false), 'Maintenance'))).toBe('Needs attention');
    expect(verdict(row(analysis('N/A', false), 'Maintenance'))).toBe('Not measured');
    expect(
      row(analysis('15.00', true), 'Maintenance').querySelector('svg')?.getAttribute('aria-hidden')
    ).toBe('true');
  });

  it('gives the reason a category could not be measured', () => {
    const data = analysis('15.00', true, {
      categories: [{ description: 'Not measurable: the reason', name: 'Community', score: 'N/A' }],
    });
    expect(value(row(data, 'Community'))).toBe('Not measurable: the reason');
  });

  it("counts a rated fork's contributors to its own commits", () => {
    const fork = analysis('15.00', true, {
      fork: { aheadBy: 10, behindBy: 0, parent: 'up/stream' },
    });
    expect(value(row(fork, 'Community'))).toBe(
      "5 contributors to the fork's own commits, bus factor of 2"
    );
  });

  it('shows a measured maintenance result as success or failure', () => {
    expect(row(analysis('15.00', true), 'Maintenance').className).toContain('border-green-400');
    expect(row(analysis('5.00', false), 'Maintenance').className).toContain('border-red-500');
  });

  it('shows an unmeasurable category as neutral, not as a failure', () => {
    const el = row(analysis('N/A', false), 'Maintenance');

    expect(el.className).toContain('border-gray-400');
    expect(el.className).not.toContain('border-red-500');
    expect(value(el)).toContain('Not measurable');
  });

  it('describes maintenance with both rates and thousands separators', () => {
    const text = value(
      row(analysis('15.00', true, {}, { closedIssues: 12000, openIssues: 345 }), 'Maintenance')
    );
    expect(text).toBe('80.00% of issues closed (12,000/12,345), 60.00% of pull requests merged');
  });

  it('describes maintenance from pull requests when issues are disabled', () => {
    const text = value(
      row(analysis('15.00', true, {}, { issueResolutionRate: 'N/A' }), 'Maintenance')
    );
    expect(text).toBe('issues not measured, 60.00% of pull requests merged');
  });

  it('describes the README, the documentation site and the contributing guide', () => {
    expect(value(row(analysis('15', true, { hasWiki: true }), 'Documentation'))).toBe(
      'Has README, no documentation site'
    );
    expect(
      value(
        row(
          analysis('15', true, {
            contributorFiles: {
              codeOfConduct: false,
              contributing: true,
              issueTemplate: false,
              pullRequestTemplate: false,
            },
            hasWebsite: true,
            readmeWords: 1234,
          }),
          'Documentation'
        )
      )
    ).toBe('README of 1,234 words, documentation site, contributing guide');
  });

  it('does not mark a repository with few stars as a weakness', () => {
    const el = row(analysis('15', true, { isPopular: false }, { stars: 80 }), 'Popularity');
    expect(el.className).toContain('border-gray-400');
    expect(value(el)).toBe('80 stars, 10 forks');
  });

  it('formats large counts and the contributors page limit', () => {
    expect(value(row(analysis('15', true, {}, { forks: 4321, stars: 123456 }), 'Popularity'))).toBe(
      '123,456 stars, 4,321 forks'
    );
    expect(value(row(analysis('15', true, {}, { contributors: 100 }), 'Community'))).toBe(
      '100+ contributors, bus factor of 2'
    );
  });

  it('exposes each explanation as an accessible, focusable tooltip', () => {
    const el = row(analysis('15', true), 'Community');
    const name = el.querySelector('[aria-describedby]') as HTMLElement;
    const tooltip = el.querySelector('[role="tooltip"]') as HTMLElement;

    expect(name.tabIndex).toBe(0);
    expect(tooltip.id).toBe(name.getAttribute('aria-describedby'));
    expect(tooltip.className).toContain('rtr-tooltip-wrap');
    expect(tooltip.textContent).toContain('bus factor');
  });

  it('marks every indicator but popularity as inherited for a copy of another repository', () => {
    const copy = analysis('N/A', false, {
      fork: { aheadBy: 0, behindBy: 0, parent: 'orig/repo' },
      notRated: 'Copy of orig/repo without changes of its own',
    });
    expect(value(row(copy, 'Activity'))).toBe('Not rated: inherited from orig/repo');
    expect(value(row(copy, 'Maintenance'))).toBe('Not rated: inherited from orig/repo');
    expect(value(row(copy, 'Popularity'))).not.toMatch(/inherited/);
  });
});
