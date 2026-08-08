import { ScoreDetails } from '@/interfaces/analysis.interface';

export interface ScoreCalculatorData {
  busFactor: number;
  contributorsCount: number;
  /** Days since the last push to the repository (not metadata updates) */
  daysSinceLastUpdate: number;
  description: null | string;
  forks: number;
  hasReadme: boolean;
  hasWebsite: boolean;
  hasWiki: boolean;
  issueResolutionRate: string;
  license: boolean;
  prMergeRate: string;
  readmeLength: number;
  recentCommits: number;
  stars: number;
}

/** Maximum points for each category; the total score is out of 100 */
export const CATEGORY_MAX = 20;

/**
 * Scoring parameters. Logarithmic scales use `log10(x + 1) * factor`,
 * so the cap is reached at `x ≈ 10^(cap / factor)`.
 */
const SCORING = {
  activity: {
    /** [days since last push, score at that point], linearly interpolated */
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
  documentation: {
    descriptionCap: 5,
    readmeCap: 5,
    readmeLengthCap: 5,
    readmeLengthFull: 500,
    readmeLengthMin: 100,
    wikiOrWebsiteCap: 5,
  },
  maintenance: {
    issueResolutionCap: 8,
    licenseBonus: 4,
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

/** Parse a percentage string ("72.50"); 'N/A' or invalid values count as 0 */
const parseRate = (rate: string): number => {
  const parsed = parseFloat(rate);
  return Number.isFinite(parsed) ? clamp(parsed, 0, 100) : 0;
};

/**
 * Calculates repository quality score based on various metrics
 */
export class ScoreCalculator {
  private data: ScoreCalculatorData;

  constructor(data: ScoreCalculatorData) {
    this.data = data;
  }

  /**
   * Calculate the overall score and detailed category scores
   * @returns Object with total score and category details
   */
  public calculate(): { details: ScoreDetails; total: string } {
    const details: ScoreDetails = {
      activity: this.activityScore(),
      community: this.communityScore(),
      documentation: this.documentationScore(),
      maintenance: this.maintenanceScore(),
      popularity: this.popularityScore(),
    };

    const total = Object.values(details).reduce((sum, score) => sum + score, 0);

    return { details, total: total.toFixed(2) };
  }

  private activityScore(): number {
    const { decay, recentCommitsCap, recentCommitsPerPoint } = SCORING.activity;
    const days = Math.max(0, this.data.daysSinceLastUpdate);

    let base = 0;
    for (let i = 1; i < decay.length; i++) {
      const [fromDay, fromScore] = decay[i - 1];
      const [toDay, toScore] = decay[i];
      if (days < toDay) {
        base = fromScore + ((toScore - fromScore) * (days - fromDay)) / (toDay - fromDay);
        break;
      }
    }

    const bonus = clamp(this.data.recentCommits / recentCommitsPerPoint, 0, recentCommitsCap);
    return clamp(base + bonus, 0, CATEGORY_MAX);
  }

  private communityScore(): number {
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

  private descriptionScore(): number {
    const length = this.data.description?.length ?? 0;
    if (length > 50) return SCORING.documentation.descriptionCap;
    if (length > 20) return 3 + (2 * (length - 20)) / 30;
    if (length > 10) return (3 * (length - 10)) / 10;
    return 0;
  }

  private documentationScore(): number {
    const d = SCORING.documentation;
    const { hasReadme, hasWebsite, hasWiki, readmeLength } = this.data;

    const readme = hasReadme ? d.readmeCap : 0;
    const wikiOrWebsite = hasWiki || hasWebsite ? d.wikiOrWebsiteCap : 0;
    const readmeLengthScore = hasReadme
      ? clamp(
          (d.readmeLengthCap * (readmeLength - d.readmeLengthMin)) /
            (d.readmeLengthFull - d.readmeLengthMin),
          0,
          d.readmeLengthCap
        )
      : 0;

    return clamp(
      readme + wikiOrWebsite + readmeLengthScore + this.descriptionScore(),
      0,
      CATEGORY_MAX
    );
  }

  /**
   * Maintenance reflects how issues and contributions are handled.
   * Commit recency is intentionally excluded: it is already part of activity.
   */
  private maintenanceScore(): number {
    const m = SCORING.maintenance;
    const issues = (parseRate(this.data.issueResolutionRate) / 100) * m.issueResolutionCap;
    const prs = (parseRate(this.data.prMergeRate) / 100) * m.prMergeCap;
    const license = this.data.license ? m.licenseBonus : 0;
    return clamp(issues + prs + license, 0, CATEGORY_MAX);
  }

  private popularityScore(): number {
    return logScore(this.data.stars, SCORING.popularity.logFactor, CATEGORY_MAX);
  }
}
