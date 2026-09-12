import { ScoreInputs } from '@/interfaces/analysis.interface';
import { ScoreCalculator } from '@/utils/score-calculator';
import { describe, expect, it } from 'vitest';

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
      maintenance: 0,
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
    const sum = Object.values(details).reduce((a, b) => a + b, 0);
    expect(parseFloat(total)).toBeCloseTo(sum, 2);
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
        expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
      }
      expect(scores[scores.length - 1]).toBe(0);
    });

    it('adds a bonus for recent commits, capped at 5', () => {
      const none = calc({ daysSinceLastUpdate: 1 }).details.activity;
      const many = calc({ daysSinceLastUpdate: 1, recentCommits: 100 }).details.activity;
      expect(many - none).toBeCloseTo(5, 5);
    });
  });

  describe('community', () => {
    it('keeps rewarding contributors beyond a handful', () => {
      const few = calc({ contributorsCount: 7 }).details.community;
      const many = calc({ contributorsCount: 60 }).details.community;
      expect(many).toBeGreaterThan(few + 2);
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
      const without = calc({ license: true }).details.maintenance;
      const withCommits = calc({ license: true, recentCommits: 50 }).details.maintenance;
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
      expect(issuesOnly).toBeCloseTo(prsOnly, 5);
    });

    it('treats N/A rates as zero', () => {
      expect(calc({ license: true }).details.maintenance).toBe(4);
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

    it('ignores README length when there is no README', () => {
      expect(calc({ hasReadme: false, readmeLength: 5000 }).details.documentation).toBe(0);
    });
  });
});
