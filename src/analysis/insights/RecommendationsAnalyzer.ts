import { evaluateRules, type InsightEntry, type InsightInputs, rateBelow } from './insight-rules';

/** Recommendations in display order; arrays are tiers where only the first match applies */
const RECOMMENDATION_RULES: InsightEntry[] = [
  // Documentation
  {
    message: "⚠️ No meaningful description - the project's purpose is not stated on GitHub",
    when: i => !i.description || i.description.length < 20,
  },
  [
    {
      message: '⚠️ No README - there is no documentation on how to install or use the project',
      when: i => !i.hasReadme && !i.readmeUnavailable,
    },
    {
      message:
        '⚠️ Very short README (under 100 words) - installation and usage are probably not documented',
      when: i => (i.readmeWords === null ? i.readmeLength < 300 : i.readmeWords < 100),
    },
  ],
  {
    message:
      '⚠️ No documentation site linked from the repository - beyond the README, documentation may be hard to find',
    when: i => !i.hasWebsite && i.contributorsCount > 3,
  },

  // License
  {
    message:
      '⚠️ No license - the terms of use are undefined, so reusing the code is legally unclear',
    when: i => !i.hasLicense,
  },

  // Activity
  [
    {
      message:
        '⚠️ No code changes in more than 6 months - check whether the project is still maintained',
      when: i => i.daysSinceLastUpdate > 180,
    },
    {
      message: '⚠️ Low recent activity - no code changes in the last 3 months',
      when: i => i.daysSinceLastUpdate > 90,
    },
  ],

  // Community
  {
    message: '⚠️ Single contributor - the project depends entirely on one person',
    when: i => !i.contributorsUnavailable && i.contributorsCount < 2,
  },
  {
    message:
      '⚠️ High bus factor risk - most of the work comes from a single contributor, although the project is used by others',
    when: i => !i.contributorsUnavailable && i.busFactor === 1 && i.stars > 50,
  },

  // Maintenance
  {
    message: '⚠️ Low issue resolution rate (<50%) - most reported issues are still open',
    when: i => rateBelow(i.issueResolutionRate, 50),
  },
  {
    message:
      '⚠️ Backlog of open pull requests - more contributions are waiting than have been handled',
    when: i => i.openPRs > 5 && i.closedPRs < i.openPRs,
  },
  {
    message:
      '⚠️ Open issues while no code has changed for over 3 months - reported problems may stay unfixed',
    when: i => i.openIssues > 0 && i.daysSinceLastUpdate > 90,
  },

  // Releases
  [
    {
      message:
        'ℹ️ No GitHub releases - versions may be published only as tags or on a package registry',
      when: i => i.releaseCount === 0 && !i.releasesUnavailable && i.daysSinceCreation > 90,
    },
    {
      message: '⚠️ Infrequent releases - more than 6 months between releases on average',
      when: i =>
        i.releaseCount > 0 &&
        i.avgReleaseFrequency !== 'N/A' &&
        parseInt(i.avgReleaseFrequency, 10) > 180,
    },
  ],
];

/**
 * RecommendationsAnalyzer identifies areas for improvement in a GitHub repository
 * based on various metrics and characteristics.
 */
export class RecommendationsAnalyzer {
  /**
   * Generate repository improvement recommendations
   * @returns Recommendation descriptions, in display order
   */
  public static generate(inputs: InsightInputs): string[] {
    return evaluateRules(RECOMMENDATION_RULES, inputs);
  }
}
