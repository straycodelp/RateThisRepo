import { describe, expect, it } from 'vitest';

import { type InsightInputs, StrengthsAnalyzer } from '@/analysis/insights';

/** A repository with no notable strength */
const plain: InsightInputs = {
  avgReleaseFrequency: 'N/A',
  busFactor: 1,
  closedPRs: 0,
  contributorsCount: 1,
  contributorsUnavailable: false,
  daysSinceCreation: 365,
  daysSinceLastUpdate: 60,
  description: 'A plain repository description',
  forks: 0,
  hasLicense: false,
  hasReadme: false,
  hasWebsite: false,
  hasWiki: false,
  issueResolutionRate: 'N/A',
  openIssues: 0,
  openPRs: 0,
  prMergeRate: 'N/A',
  readmeLength: 0,
  readmeUnavailable: false,
  readmeWords: null,
  recentCommits: 0,
  releaseCount: 0,
  releasesUnavailable: false,
  stars: 0,
  totalIssues: 0,
};

const identify = (overrides: Partial<InsightInputs>) =>
  StrengthsAnalyzer.identify({ ...plain, ...overrides });

describe('StrengthsAnalyzer', () => {
  it('finds nothing for a plain repository', () => {
    expect(identify({})).toEqual([]);
  });

  it('does not call many releases regular when they are far apart', () => {
    expect(identify({ avgReleaseFrequency: '200', releaseCount: 6 })).toEqual([]);
  });

  it('claims no community strength without the contributors list', () => {
    expect(
      identify({ busFactor: 5, contributorsCount: 500, contributorsUnavailable: true })
    ).toEqual([]);
  });

  it.each<[string, Partial<InsightInputs>, string]>([
    ['extreme popularity', { stars: 5001 }, 'Extremely popular'],
    ['high popularity', { stars: 1001 }, 'Highly popular'],
    ['good popularity', { stars: 101 }, 'Good popularity'],
    ['forks', { forks: 101 }, 'Strong fork count'],
    ['large contributor base', { contributorsCount: 21 }, 'Exceptional contributor base'],
    ['strong contributor base', { contributorsCount: 11 }, 'Strong contributor base'],
    ['shared ownership', { busFactor: 2, contributorsCount: 6 }, 'shared project ownership'],
    ['low bus factor risk', { busFactor: 3 }, 'Low bus factor risk'],
    ['very frequent commits', { recentCommits: 51 }, 'Exceptionally active'],
    ['frequent commits', { recentCommits: 31 }, 'Very active development'],
    ['steady activity', { recentCommits: 11 }, 'Steady recent development'],
    ['recent updates', { daysSinceLastUpdate: 6, recentCommits: 6 }, 'Actively maintained'],
    ['excellent issue handling', { issueResolutionRate: '80.01' }, 'Excellent issue resolution'],
    [
      'good issue handling',
      { issueResolutionRate: '60.01', totalIssues: 21 },
      'Good issue handling',
    ],
    ['strong PR process', { closedPRs: 21, prMergeRate: '70.01' }, 'Strong pull request'],
    ['extensive releases', { releaseCount: 21 }, 'Extensive release history'],
    [
      'regular releases',
      { avgReleaseFrequency: '90', releaseCount: 6 },
      'new versions at least every 3 months',
    ],
    ['license', { hasLicense: true, issueResolutionRate: '50.00' }, 'Clear licensing'],
    [
      'comprehensive docs',
      { hasReadme: true, hasWebsite: true, readmeLength: 1001 },
      'Comprehensive documentation',
    ],
    [
      'README and website',
      { hasReadme: true, hasWebsite: true },
      'README and a documentation site',
    ],
    ['detailed README', { hasReadme: true, readmeLength: 1001 }, 'Detailed README'],
    ['README', { hasReadme: true }, 'Project provides README'],
  ])('recognises %s', (_, overrides, expected) => {
    const strengths = identify(overrides);
    expect(strengths).toHaveLength(1);
    expect(strengths[0]).toContain(expected);
  });

  it('does not list the license when maintenance, which scores it, is not measurable', () => {
    const strengths = identify({
      hasLicense: true,
      issueResolutionRate: 'N/A',
      prMergeRate: 'N/A',
    });
    expect(strengths.join()).not.toContain('licensing');
  });

  it('uses only the highest tier of a group', () => {
    const strengths = identify({ stars: 6000 });
    expect(strengths.filter(s => s.startsWith('⭐'))).toHaveLength(1);
  });

  it.each<[string, Partial<InsightInputs>]>([
    ['popularity at the threshold', { stars: 100 }],
    ['shared ownership without bus factor', { busFactor: 1, contributorsCount: 6 }],
    ['recent push without commits', { daysSinceLastUpdate: 1, recentCommits: 5 }],
    ['good issue rate on few issues', { issueResolutionRate: '70', totalIssues: 20 }],
    ['high merge rate on few PRs', { closedPRs: 20, prMergeRate: '90' }],
    ['unknown rates', { issueResolutionRate: 'N/A', prMergeRate: 'N/A', totalIssues: 100 }],
  ])('does not over-credit %s', (_, overrides) => {
    expect(identify(overrides)).toEqual([]);
  });

  it('keeps strengths in display order', () => {
    const strengths = identify({
      forks: 200,
      hasLicense: true,
      issueResolutionRate: '50.00',
      recentCommits: 40,
      stars: 2000,
    });
    expect(strengths.map(s => Array.from(s)[0])).toEqual(['⭐', '🍴', '📈', '📜']);
  });
});
