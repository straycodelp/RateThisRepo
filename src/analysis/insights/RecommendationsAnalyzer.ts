import { evaluateRules, type InsightEntry, type InsightInputs, rateBelow } from './insight-rules';

/** Recommendations in display order; arrays are tiers where only the first match applies */
const RECOMMENDATION_RULES: InsightEntry[] = [
  // Documentation
  {
    message:
      "⚠️ The repository lacks a detailed description - add a clear explanation of the project's purpose",
    when: i => !i.description || i.description.length < 20,
  },
  [
    {
      message:
        '⚠️ Missing README file - add a comprehensive README to help users understand and use your project',
      when: i => !i.hasReadme,
    },
    {
      message:
        '⚠️ README is too brief - expand it to include installation, usage, and contribution guidelines',
      when: i => i.readmeLength < 300,
    },
  ],
  {
    message:
      '⚠️ Consider adding a wiki or website for more detailed documentation as your contributor base grows',
    when: i => !i.hasWiki && !i.hasWebsite && i.contributorsCount > 3,
  },

  // License
  {
    message:
      '⚠️ Missing a defined license - add one to clarify how others can use and contribute to your code',
    when: i => !i.hasLicense,
  },

  // Activity
  [
    {
      message:
        "⚠️ Repository hasn't been updated in more than 6 months - provide a status update or mark as archived if no longer maintained",
      when: i => i.daysSinceLastUpdate > 180,
    },
    {
      message: '⚠️ Low recent activity - project may appear abandoned without regular updates',
      when: i => i.daysSinceLastUpdate > 90,
    },
  ],

  // Community
  {
    message:
      '⚠️ Single-contributor project - consider recruiting additional contributors for project sustainability',
    when: i => i.contributorsCount < 2,
  },
  {
    message:
      '⚠️ High bus factor risk - project depends heavily on a single contributor which is risky for a popular project',
    when: i => i.busFactor === 1 && i.stars > 50,
  },

  // Maintenance
  {
    message:
      '⚠️ Low issue resolution rate (<50%) - prioritize addressing open issues to improve user confidence',
    when: i => rateBelow(i.issueResolutionRate, 50),
  },
  {
    message:
      '⚠️ Backlog of open pull requests - review and address pending contributions to encourage further participation',
    when: i => i.openPRs > 5 && i.closedPRs < i.openPRs,
  },
  {
    message:
      "⚠️ Open issues with no recent activity - triage issues and update status even if they can't be fixed immediately",
    when: i => i.openIssues > 0 && i.daysSinceLastUpdate > 90,
  },

  // Releases
  [
    {
      message:
        '⚠️ No formal releases found - create tagged releases for better versioning and user adoption',
      when: i => i.releaseCount === 0 && i.daysSinceCreation > 90,
    },
    {
      message:
        '⚠️ Infrequent releases - consider more regular release cycles to provide users with stable versions',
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
