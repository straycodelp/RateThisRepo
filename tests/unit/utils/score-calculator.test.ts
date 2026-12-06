import { describe, expect, it } from 'vitest';

import { type ScoreInputs } from '@/interfaces/analysis.interface';
import { ScoreCalculator } from '@/utils/score-calculator';

const baseData: ScoreInputs = {
  busFactor: 1,
  contributorsCount: 0,
  daysSinceLastUpdate: 1000,
  description: null,
  forks: 0,
  hasReadme: false,
  hasWebsite: false,
  hasWiki: false,
  issueResolutionRate: 'N/A',
  license: false,
  prMergeRate: 'N/A',
  readmeLength: 0,
  recentCommits: 0,
  stars: 0,
};

const calc = (overrides: Partial<ScoreInputs>) =>
  new ScoreCalculator({ ...baseData, ...overrides }).calculate();

describe('ScoreCalculator', () => {
  it('returns zero for an empty, abandoned repository', () => {
    const { details, total } = calc({});
    expect(details).toEqual({
      activity: 0,
      community: 0,
      documentation: 0,
      // No issues or pull requests to judge: unknown, not zero
      maintenance: null,
      popularity: 0,
    });
    expect(total).toBe('0.00');
  });

  it('total equals the sum of categories', () => {
    const { details, total } = calc({
      busFactor: 3,
      contributorsCount: 12,
      daysSinceLastUpdate: 3,
      description: 'A reasonably long description of what the project does',
      forks: 250,
      hasReadme: true,
      issueResolutionRate: '70.00',
      license: true,
      prMergeRate: '80.00',
      readmeLength: 2000,
      recentCommits: 15,
      stars: 4000,
    });
    const sum = Object.values(details).reduce<number>((a, b) => a + (b ?? NaN), 0);
    expect(parseFloat(total)).toBeCloseTo(sum, 2);
  });

  describe('inactivity adjustment', () => {
    const lively = {
      busFactor: 3,
      contributorsCount: 50,
      description: 'A reasonably long description of what the project does',
      forks: 3000,
      hasReadme: true,
      issueResolutionRate: '90.00',
      license: true,
      prMergeRate: '60.00',
      readmeLength: 5000,
      stars: 25_000,
    };

    it('does not change the total during the first year', () => {
      const result = calc({ ...lively, daysSinceLastUpdate: 300 });
      const sum = Object.values(result.details).reduce<number>((a, b) => a + (b ?? 0), 0);
      expect(result.inactivityFactor).toBe(1);
      expect(parseFloat(result.total)).toBeCloseTo(sum, 2);
    });

    it('halves the total after two years without pushes, keeping category scores', () => {
      const fresh = calc({ ...lively, daysSinceLastUpdate: 800 });
      const sum = Object.values(fresh.details).reduce<number>((a, b) => a + (b ?? 0), 0);
      expect(fresh.inactivityFactor).toBe(0.5);
      expect(parseFloat(fresh.total)).toBeCloseTo(sum * 0.5, 2);
      // Category scores are unchanged: only the total is adjusted
      expect(fresh.details.community).toBe(
        calc({ ...lively, daysSinceLastUpdate: 10 }).details.community
      );
    });

    it('halves the total of archived repositories', () => {
      const result = calc({ ...lively, archived: true, daysSinceLastUpdate: 10 });
      expect(result.inactivityFactor).toBe(0.5);
    });
  });

  it('scales the total over measurable categories only', () => {
    const { details, total } = calc({
      daysSinceLastUpdate: 0,
      hasReadme: true,
      readmeLength: 1000,
      stars: 100_000,
    });
    expect(details.maintenance).toBeNull();
    const measured = [
      details.popularity,
      details.activity,
      details.community,
      details.documentation,
    ];
    const expected = (measured.reduce<number>((a, b) => a + (b ?? 0), 0) / 80) * 100;
    expect(parseFloat(total)).toBeCloseTo(expected, 2);
  });

  it('keeps every category within 0..20 even with extreme inputs', () => {
    const { details } = calc({
      busFactor: 4,
      contributorsCount: 100,
      daysSinceLastUpdate: 0,
      description: 'x'.repeat(500),
      forks: 1_000_000,
      hasReadme: true,
      hasWebsite: true,
      hasWiki: true,
      issueResolutionRate: '100.00',
      license: true,
      prMergeRate: '100.00',
      readmeLength: 100_000,
      recentCommits: 100,
      stars: 10_000_000,
    });
    for (const value of Object.values(details)) {
      expect(value).not.toBeNull();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(20);
    }
  });

  describe('popularity', () => {
    it('does not saturate at a few thousand stars', () => {
      const medium = calc({ stars: 1_500 }).details.popularity;
      const huge = calc({ stars: 200_000 }).details.popularity;
      expect(medium).toBeLessThan(15);
      expect(huge).toBeGreaterThan(medium + 5);
    });

    it('reaches the maximum around 100k stars', () => {
      expect(calc({ stars: 100_000 }).details.popularity).toBeCloseTo(20, 0);
    });
  });

  describe('activity', () => {
    it('decreases monotonically with days since last push', () => {
      const days = [0, 6, 7, 29, 30, 89, 90, 179, 180, 364, 365];
      const scores = days.map(d => calc({ daysSinceLastUpdate: d }).details.activity);
      for (let i = 1; i < scores.length; i++) {
        expect(scores[i]).toBeLessThanOrEqual(scores[i - 1] ?? Infinity);
      }
      expect(scores[scores.length - 1]).toBe(0);
    });

    it('adds a bonus for recent commits, capped at 5', () => {
      const none = calc({ daysSinceLastUpdate: 1 }).details.activity;
      const many = calc({ daysSinceLastUpdate: 1, recentCommits: 100 }).details.activity;
      expect(many - none).toBeCloseTo(5, 5);
    });

    it('rescales the push-based part when the commit list is unavailable', () => {
      const known = calc({ daysSinceLastUpdate: 0, recentCommits: 0 }).details.activity;
      const unknown = calc({
        daysSinceLastUpdate: 0,
        recentCommits: 0,
        recentCommitsUnavailable: true,
      }).details.activity;
      expect(known).toBeCloseTo(15, 5);
      expect(unknown).toBeCloseTo(20, 5);
    });
  });

  describe('community', () => {
    it('keeps rewarding contributors beyond a handful', () => {
      const few = calc({ contributorsCount: 7 }).details.community ?? 0;
      const many = calc({ contributorsCount: 60 }).details.community ?? 0;
      expect(many).toBeGreaterThan(few + 2);
    });

    it('is not measurable without the contributors list', () => {
      const result = calc({ busFactor: 1, contributorsCount: 0, contributorsUnavailable: true });
      expect(result.details.community).toBeNull();
      // The total is computed over the other categories
      expect(Number.isFinite(parseFloat(result.total))).toBe(true);
    });

    it('caps the contributor component at 10', () => {
      expect(calc({ contributorsCount: 1000 }).details.community).toBeCloseTo(10, 5);
    });

    it('does not give negative points for bus factor 1', () => {
      expect(calc({ busFactor: 1 }).details.community).toBe(0);
    });
  });

  describe('maintenance', () => {
    it('does not depend on recent commits (already counted in activity)', () => {
      const base = { issueResolutionRate: '50.00', license: true };
      const without = calc(base).details.maintenance;
      const withCommits = calc({ ...base, recentCommits: 50 }).details.maintenance;
      expect(withCommits).toBe(without);
    });

    it('gives the full 20 points to a perfect, licensed project', () => {
      const { maintenance } = calc({
        issueResolutionRate: '100.00',
        license: true,
        prMergeRate: '100.00',
      }).details;
      expect(maintenance).toBeCloseTo(20, 5);
    });

    it('weights issue and PR handling equally', () => {
      const issuesOnly = calc({ issueResolutionRate: '100.00' }).details.maintenance;
      const prsOnly = calc({ prMergeRate: '100.00' }).details.maintenance;
      expect(issuesOnly).toBeCloseTo(prsOnly ?? NaN, 5);
    });

    describe('small samples', () => {
      // Issues only, no license: maintenance = adjusted rate × 8 points out of 12, × 20
      const issues = (rate: string, count?: number) =>
        calc({ issueResolutionRate: rate, issuesCount: count }).details.maintenance ?? NaN;

      it('does not give full marks for one issue out of one', () => {
        // (100 × 1 + 75 × 5) / 6 ≈ 79.17%
        expect(issues('100.00', 1)).toBeCloseTo(10.56, 2);
      });

      it('does not give zero for one open issue out of one', () => {
        // (0 × 1 + 75 × 5) / 6 = 62.5%
        expect(issues('0.00', 1)).toBeCloseTo(8.333, 3);
      });

      it('barely changes a rate measured on thousands of items', () => {
        expect(issues('94.78', 2298)).toBeCloseTo(issues('94.78'), 1);
      });

      it('uses the rate as is when the count is unknown (older stored inputs)', () => {
        expect(issues('100.00')).toBeCloseTo(13.333, 3);
      });

      it('adjusts the merge rate by the number of closed pull requests', () => {
        const prs = calc({ prMergeRate: '100.00', prsClosedCount: 3 }).details.maintenance;
        // (100 × 3 + 75 × 5) / 8 = 84.375%
        expect(prs).toBeCloseTo(11.25, 5);
      });
    });

    it('is not measurable without issue or pull request data', () => {
      expect(calc({ license: true }).details.maintenance).toBeNull();
    });

    it('rescales over the available components when one rate is unknown', () => {
      // issues 100% (8) + license (4) out of 12 available points
      expect(
        calc({ issueResolutionRate: '100.00', license: true }).details.maintenance
      ).toBeCloseTo(20, 5);
      // issues 50% (4) out of 12
      expect(calc({ prMergeRate: '50.00' }).details.maintenance).toBeCloseTo((4 / 12) * 20, 5);
    });
  });

  describe('documentation', () => {
    it('awards full points for complete documentation', () => {
      const { documentation } = calc({
        description: 'A description that is definitely longer than fifty characters',
        hasReadme: true,
        hasWiki: true,
        readmeLength: 1000,
      }).details;
      expect(documentation).toBe(20);
    });

    it('scores the known parts when the README could not be retrieved', () => {
      const { documentation } = calc({
        description: 'A description that is definitely longer than fifty characters',
        hasDocumentationSite: true,
        hasReadme: false,
        readmeUnavailable: true,
      }).details;
      // Description and site are complete: unknown README does not lower the score
      expect(documentation).toBe(20);
    });

    it('measures README substance in words of prose when they are known', () => {
      const base = { description: 'x'.repeat(10), hasReadme: true, readmeLength: 5000 };
      expect(calc({ ...base, readmeWords: 400 }).details.documentation).toBe(20);
      // A large README made of badges and links: README points, no substance
      expect(calc({ ...base, readmeWords: 50 }).details.documentation).toBe(10);
    });

    it('gives a documentation site the substance points of a full README', () => {
      const { documentation } = calc({
        description: 'x'.repeat(10),
        hasDocumentationSite: true,
        hasReadme: true,
        readmeWords: 20,
      }).details;
      expect(documentation).toBe(20);
    });

    it('does not count the wiki as documentation', () => {
      const base = { description: 'x'.repeat(10), hasReadme: true, readmeWords: 20 };
      expect(calc({ ...base, hasWiki: true }).details.documentation).toBe(
        calc(base).details.documentation
      );
    });

    it('adds contributor documentation when it is known', () => {
      const base = { description: 'x'.repeat(10), hasReadme: true, readmeWords: 400 };
      const none = {
        codeOfConduct: false,
        contributing: false,
        issueTemplate: false,
        pullRequestTemplate: false,
      };
      expect(calc({ ...base, contributorFiles: none }).details.documentation).toBe(16);
      expect(
        calc({
          ...base,
          contributorFiles: {
            ...none,
            codeOfConduct: true,
            contributing: true,
            issueTemplate: true,
          },
        }).details.documentation
      ).toBe(20);
    });

    it('ignores README length when there is no README', () => {
      expect(calc({ hasReadme: false, readmeLength: 5000 }).details.documentation).toBe(0);
    });
  });

  describe('parts', () => {
    const sum = (parts: Array<{ max: number; points: number }>) =>
      parts.reduce((total, part) => total + part.points, 0);

    it('explains every category with the points that make up its score', () => {
      const { details, parts } = calc({
        busFactor: 2,
        contributorsCount: 12,
        daysSinceLastUpdate: 3,
        description: 'Parses dates',
        forks: 40,
        hasReadme: true,
        issueResolutionRate: '90.00',
        issuesCount: 1000,
        license: true,
        prMergeRate: '50.00',
        prsClosedCount: 1000,
        readmeWords: 225,
        recentCommits: 8,
        stars: 1234,
      });

      expect(parts.popularity).toEqual([
        { label: 'Stars (1,234)', max: 20, points: details.popularity },
      ]);
      expect(parts.activity.map(p => [p.label, p.max])).toEqual([
        ['Last commit 3 days ago', 15],
        ['Commits in the last 30 days (8)', 5],
      ]);
      expect(sum(parts.activity)).toBeCloseTo(details.activity);
      expect(parts.community.map(p => p.label)).toEqual([
        'Contributors (12)',
        'Forks (40)',
        'Bus factor (2)',
      ]);
      expect(sum(parts.community)).toBeCloseTo(details.community ?? NaN);
      expect(parts.maintenance.map(p => [p.label, p.max])).toEqual([
        ['Issues closed (90% of 1,000)', 8],
        ['Pull requests merged (50% of 1,000)', 8],
        ['License', 4],
      ]);
      expect(sum(parts.maintenance)).toBeCloseTo(details.maintenance ?? NaN);
      expect(parts.documentation.map(p => [p.label, p.max])).toEqual([
        ['README', 4],
        ['README of 225 words, no documentation site', 8],
        ['Description', 4],
      ]);
      // 225 words: halfway between 50 and 400
      expect(parts.documentation[1]?.points).toBeCloseTo(4);
    });

    it('names what is missing', () => {
      const { parts } = calc({ issueResolutionRate: '10.00' });
      expect(parts.maintenance.at(-1)).toEqual({ label: 'No license', max: 4, points: 0 });
      expect(parts.documentation.map(p => p.label)).toEqual([
        'No README',
        'No README or documentation site',
        'No description',
      ]);
    });

    it('credits the documentation site when it outweighs the README', () => {
      const { parts } = calc({ hasDocumentationSite: true, hasReadme: true, readmeWords: 20 });
      expect(parts.documentation[1]).toEqual({ label: 'Documentation site', max: 8, points: 8 });
    });

    it('lists the contributor files found', () => {
      const { parts } = calc({
        contributorFiles: {
          codeOfConduct: true,
          contributing: true,
          issueTemplate: false,
          pullRequestTemplate: false,
        },
      });
      expect(parts.documentation.at(-1)).toEqual({
        label: 'Contributor files: contributing guide, code of conduct',
        max: 4,
        points: 3,
      });
    });

    it('leaves out unknown parts, so their maximums sum to less than 20', () => {
      const { parts } = calc({
        prMergeRate: '80.00',
        readmeUnavailable: true,
        recentCommitsUnavailable: true,
      });
      expect(parts.activity.map(p => p.label)).toEqual(['Last commit 1,000 days ago']);
      expect(parts.maintenance.map(p => p.label)).toEqual([
        'Pull requests merged (80%)',
        'No license',
      ]);
      expect(parts.documentation.map(p => p.label)).toEqual([
        'No documentation site',
        'No description',
      ]);
    });

    it('has no parts for unmeasurable categories', () => {
      const { parts } = calc({ contributorsUnavailable: true });
      expect(parts.community).toEqual([]);
      expect(parts.maintenance).toEqual([]);
    });
  });
});
