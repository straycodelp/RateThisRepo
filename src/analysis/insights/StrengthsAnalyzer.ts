import { evaluateRules, type InsightEntry, type InsightInputs, rateAbove } from './insight-rules';

/** Strengths in display order; arrays are tiers where only the first match applies */
const STRENGTH_RULES: InsightEntry[] = [
  // Popularity
  [
    {
      message: '⭐ Extremely popular repository with widespread adoption',
      when: i => i.stars > 5000,
    },
    {
      message: '⭐ Highly popular repository with significant community interest',
      when: i => i.stars > 1000,
    },
    { message: '⭐ Good popularity with the developer community', when: i => i.stars > 100 },
  ],
  {
    message: '🍴 Strong fork count indicating high reuse and adaptation',
    when: i => i.forks > 100,
  },

  // Community
  [
    {
      message: '👥 Exceptional contributor base with a large number of developers',
      when: i => !i.contributorsUnavailable && i.contributorsCount > 20,
    },
    {
      message: '👥 Strong contributor base with multiple developers contributing to the codebase',
      when: i => !i.contributorsUnavailable && i.contributorsCount > 10,
    },
    {
      message: '👥 Healthy contributor community with shared project ownership',
      when: i => !i.contributorsUnavailable && i.contributorsCount > 5 && i.busFactor > 1,
    },
  ],
  {
    message: '🚌 Low bus factor risk - development is well-distributed among contributors',
    when: i => !i.contributorsUnavailable && i.busFactor >= 3,
  },

  // Activity
  [
    {
      message: '📈 Exceptionally active development with very frequent commits',
      when: i => i.recentCommits > 50,
    },
    {
      message: '📈 Very active development with frequent commits',
      when: i => i.recentCommits > 30,
    },
    { message: '📈 Steady recent development activity', when: i => i.recentCommits > 10 },
  ],
  {
    message: '⚡ Actively maintained with recent updates',
    when: i => i.daysSinceLastUpdate < 7 && i.recentCommits > 5,
  },

  // Maintenance
  [
    {
      message: '🔧 Excellent issue resolution rate (>80%)',
      when: i => rateAbove(i.issueResolutionRate, 80),
    },
    {
      message: '🔧 Good issue handling with consistent resolution',
      when: i => rateAbove(i.issueResolutionRate, 60) && i.totalIssues > 20,
    },
  ],
  {
    message: '🔀 Strong pull request process with high merge rate',
    when: i => rateAbove(i.prMergeRate, 70) && i.closedPRs > 20,
  },

  // Releases
  [
    {
      message: '📦 Extensive release history demonstrating project maturity',
      when: i => i.releaseCount > 20,
    },
    {
      message: '🚀 Several releases published, with new versions at least every 3 months',
      when: i =>
        i.releaseCount > 5 &&
        i.avgReleaseFrequency !== 'N/A' &&
        parseInt(i.avgReleaseFrequency, 10) <= 90,
    },
  ],

  // Documentation
  // The license is scored with maintenance: not a strength when that is not measurable
  {
    message: '📜 Clear licensing information',
    when: i => i.hasLicense && [i.issueResolutionRate, i.prMergeRate].some(r => r !== 'N/A'),
  },
  [
    {
      message: '📚 Comprehensive documentation with a detailed README and a documentation site',
      when: i => i.hasWebsite && i.hasReadme && detailedReadme(i),
    },
    {
      message: '📚 Well-documented with a README and a documentation site',
      when: i => i.hasWebsite && i.hasReadme,
    },
    {
      message: '📄 Detailed README with comprehensive information',
      when: i => i.hasReadme && detailedReadme(i),
    },
    { message: '📄 Project provides README documentation', when: i => i.hasReadme },
  ],
];

/**
 * StrengthsAnalyzer identifies the strengths of a GitHub repository
 * based on various metrics and characteristics.
 */
export class StrengthsAnalyzer {
  /**
   * Identify repository strengths based on metrics
   * @returns Strength descriptions, in display order
   */
  public static identify(inputs: InsightInputs): string[] {
    return evaluateRules(STRENGTH_RULES, inputs);
  }
}

/** At least 400 words of prose (older analyses: over 1000 bytes) */
function detailedReadme(i: InsightInputs): boolean {
  return i.readmeWords === null ? i.readmeLength > 1000 : i.readmeWords >= 400;
}
