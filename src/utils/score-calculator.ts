import { type ScoreDetails, type ScoreInputs } from '@/interfaces/analysis.interface';

import { inactivityFactor } from './inactivity';

export interface ScoreResult {
  details: ScoreDetails;
  /** Factor applied to the total for inactivity (1 = none) */
  inactivityFactor: number;
  total: string;
}

/** Maximum points for each category; the total score is out of 100 */
export const CATEGORY_MAX = 20;

/**
 * Scoring parameters. Logarithmic scales use `log10(x + 1) * factor`,
 * so the cap is reached at `x ≈ 10^(cap / factor)`.
 */
const SCORING = {
  activity: {
    /** [days since the latest commit, score at that point], linearly interpolated */
    decay: [
      [0, 15],
      [7, 12],
      [30, 10],
      [90, 7],
      [180, 3],
      [365, 0],
    ] as const,
    recentCommitsCap: 5,
    recentCommitsPerPoint: 4,
  },
  community: {
    busFactorCap: 4,
    busFactorPerLevel: 2,
    contributorsCap: 10,
    contributorsLogFactor: 5, // cap reached at ~100 contributors
    forksCap: 6,
    forksLogFactor: 3, // cap reached at ~100 forks
  },
  /**
   * A README, then usage documentation: a substantial README or a documentation
   * site (vite, go and rust keep short READMEs and document on their sites), a
   * stated purpose, and files for contributors. Calibrated on 23 real repositories.
   */
  documentation: {
    contributorsCap: 4,
    descriptionCap: 4,
    /** Description length that states a purpose */
    descriptionFull: 10,
    /** Older inputs without words: bytes from which the README counts as substantial */
    readmeBytesFull: 500,
    readmeBytesMin: 100,
    readmeCap: 4,
    readmeWordsFull: 400,
    readmeWordsMin: 50,
    usageCap: 8,
  },
  maintenance: {
    issueResolutionCap: 8,
    licenseBonus: 4,
    /**
     * Small samples: each rate is computed as if `priorWeight` more items had
     * the typical rate `priorRate`, so 1 closed issue out of 1 is not a perfect
     * score. Negligible from a few dozen items.
     */
    priorRate: 75,
    priorWeight: 5,
    prMergeCap: 8,
  },
  popularity: {
    logFactor: 4, // cap reached at ~100k stars
  },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const logScore = (value: number, factor: number, cap: number): number =>
  clamp(Math.log10(Math.max(0, value) + 1) * factor, 0, cap);

/** Parse a percentage string ("72.50"); 'N/A' or invalid values mean "unknown" */
const parseRate = (rate: string): null | number => {
  const parsed = parseFloat(rate);
  return Number.isFinite(parsed) ? clamp(parsed, 0, 100) : null;
};

/**
 * Calculates repository quality score based on various metrics
 */
export class ScoreCalculator {
  private data: ScoreInputs;

  constructor(data: ScoreInputs) {
    this.data = data;
  }

  /**
   * Calculate the overall score and detailed category scores
   * @returns Object with total score and category details
   */
  public calculate(): ScoreResult {
    const details: ScoreDetails = {
      activity: this.activityScore(),
      community: this.communityScore(),
      documentation: this.documentationScore(),
      maintenance: this.maintenanceScore(),
      popularity: this.popularityScore(),
    };

    // Unknown is not bad: unmeasurable categories are left out and the
    // total is scaled over the measurable ones (identical when all are measurable)
    const measured = Object.values(details).filter((score): score is number => score !== null);
    const categoriesTotal =
      measured.length === 0
        ? 0
        : (measured.reduce((sum, score) => sum + score, 0) / (measured.length * CATEGORY_MAX)) *
          100;

    // Community and maintenance describe the whole history: scale the total
    // down for projects without pushes for a long time, or archived
    const factor = inactivityFactor(this.data.daysSinceLastUpdate, this.data.archived ?? false);

    return {
      details,
      inactivityFactor: factor,
      total: (categoriesTotal * factor).toFixed(2),
    };
  }

  private activityScore(): number {
    const { decay, recentCommitsCap, recentCommitsPerPoint } = SCORING.activity;
    const days = Math.max(0, this.data.daysSinceLastUpdate);

    let base = 0;
    for (let i = 1; i < decay.length; i++) {
      const from = decay[i - 1];
      const to = decay[i];
      if (!from || !to) break;
      const [fromDay, fromScore] = from;
      const [toDay, toScore] = to;
      if (days < toDay) {
        base = fromScore + ((toScore - fromScore) * (days - fromDay)) / (toDay - fromDay);
        break;
      }
    }

    // Without the commit list, judge on push recency alone, scaled to the full range
    if (this.data.recentCommitsUnavailable) {
      const maxBase = decay[0][1];
      return clamp((base / maxBase) * CATEGORY_MAX, 0, CATEGORY_MAX);
    }

    const bonus = clamp(this.data.recentCommits / recentCommitsPerPoint, 0, recentCommitsCap);
    return clamp(base + bonus, 0, CATEGORY_MAX);
  }

  private communityScore(): null | number {
    // Unknown is not bad: without the contributors list the community is not measured
    if (this.data.contributorsUnavailable) return null;
    const c = SCORING.community;
    const contributors = logScore(
      this.data.contributorsCount,
      c.contributorsLogFactor,
      c.contributorsCap
    );
    const forks = logScore(this.data.forks, c.forksLogFactor, c.forksCap);
    const busFactor = clamp((this.data.busFactor - 1) * c.busFactorPerLevel, 0, c.busFactorCap);
    return clamp(contributors + forks + busFactor, 0, CATEGORY_MAX);
  }

  /** Files for contributors (CONTRIBUTING 2, code of conduct 1, templates 1); null when unknown */
  private contributorDocsScore(): null | number {
    const files = this.data.contributorFiles;
    if (!files) return null;
    return (
      (files.contributing ? 2 : 0) +
      (files.codeOfConduct ? 1 : 0) +
      (files.issueTemplate || files.pullRequestTemplate ? 1 : 0)
    );
  }

  private descriptionScore(): number {
    const d = SCORING.documentation;
    const length = this.data.description?.trim().length ?? 0;
    return clamp(length / d.descriptionFull, 0, 1) * d.descriptionCap;
  }

  private documentationScore(): number {
    const d = SCORING.documentation;
    const { hasReadme, readmeLength, readmeUnavailable, readmeWords } = this.data;
    const site = (this.data.hasDocumentationSite ?? this.data.hasWebsite) ? d.usageCap : 0;
    const description = this.descriptionScore();
    const contributors = this.contributorDocsScore();

    // Unknown parts (README request failed, contributor files of forks) are left out
    // and the known ones are scaled to the full range
    const scaled = (points: number, max: number): number =>
      clamp((points / max) * CATEGORY_MAX, 0, CATEGORY_MAX);
    const contributorPoints = contributors ?? 0;
    const contributorMax = contributors === null ? 0 : d.contributorsCap;

    if (readmeUnavailable) {
      return scaled(
        site + description + contributorPoints,
        d.usageCap + d.descriptionCap + contributorMax
      );
    }

    const substance = !hasReadme
      ? 0
      : readmeWords !== undefined
        ? clamp((readmeWords - d.readmeWordsMin) / (d.readmeWordsFull - d.readmeWordsMin), 0, 1)
        : clamp((readmeLength - d.readmeBytesMin) / (d.readmeBytesFull - d.readmeBytesMin), 0, 1);
    const usage = (hasReadme ? d.readmeCap : 0) + Math.max(substance * d.usageCap, site);

    return scaled(
      usage + description + contributorPoints,
      d.readmeCap + d.usageCap + d.descriptionCap + contributorMax
    );
  }

  /**
   * Maintenance reflects how issues and contributions are handled.
   * Commit recency is intentionally excluded: it is already part of activity.
   * Unknown rates (no data) are left out and the rest is scaled to 20;
   * with neither issue nor pull request data the category is not measurable.
   */
  private maintenanceScore(): null | number {
    const m = SCORING.maintenance;
    const components = [
      {
        cap: m.issueResolutionCap,
        rate: sampleAdjusted(parseRate(this.data.issueResolutionRate), this.data.issuesCount),
      },
      {
        cap: m.prMergeCap,
        rate: sampleAdjusted(parseRate(this.data.prMergeRate), this.data.prsClosedCount),
      },
    ].filter((c): c is { cap: number; rate: number } => c.rate !== null);

    if (components.length === 0) return null;

    const points =
      components.reduce((sum, c) => sum + (c.rate / 100) * c.cap, 0) +
      (this.data.license ? m.licenseBonus : 0);
    const available = components.reduce((sum, c) => sum + c.cap, 0) + m.licenseBonus;
    return clamp((points / available) * CATEGORY_MAX, 0, CATEGORY_MAX);
  }

  private popularityScore(): number {
    return logScore(this.data.stars, SCORING.popularity.logFactor, CATEGORY_MAX);
  }
}

/**
 * Pull a rate measured on few items towards the typical rate
 * @param rate Measured percentage, or null when unknown
 * @param count Number of items it was measured on (undefined: use the rate as is)
 */
export function sampleAdjusted(rate: null | number, count: number | undefined): null | number {
  if (rate === null || count === undefined || count <= 0) return rate;
  const { priorRate, priorWeight } = SCORING.maintenance;
  return (rate * count + priorRate * priorWeight) / (count + priorWeight);
}
