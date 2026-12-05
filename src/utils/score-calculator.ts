import {
  type ScoreDetails,
  type ScoreInputs,
  type ScorePart,
} from '@/interfaces/analysis.interface';

import { inactivityFactor } from './inactivity';

export interface ScoreResult {
  details: ScoreDetails;
  /** Factor applied to the total for inactivity (1 = none) */
  inactivityFactor: number;
  /** What each category's score is made of (empty for unmeasurable categories) */
  parts: Record<keyof ScoreDetails, ScorePart[]>;
  total: string;
}

/** Parts of each category; null for unmeasurable categories */
type ScoreParts = {
  [K in keyof ScoreDetails]: null extends ScoreDetails[K] ? null | ScorePart[] : ScorePart[];
};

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

const count = (value: number): string => Math.round(value).toLocaleString('en-US');

const part = (label: string, points: number, max: number): ScorePart => ({ label, max, points });

/**
 * A category's score from its known parts, scaled to CATEGORY_MAX: unknown parts are
 * left out rather than counted as zero (identical when all parts are known)
 */
const scoreOf = (parts: ScorePart[]): number => {
  const max = parts.reduce((sum, p) => sum + p.max, 0);
  const points = parts.reduce((sum, p) => sum + p.points, 0);
  return max === 0 ? 0 : clamp((points / max) * CATEGORY_MAX, 0, CATEGORY_MAX);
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
   * @returns Object with total score, category scores and the parts of each
   */
  public calculate(): ScoreResult {
    const parts: ScoreParts = {
      activity: this.activityParts(),
      community: this.communityParts(),
      documentation: this.documentationParts(),
      maintenance: this.maintenanceParts(),
      popularity: this.popularityParts(),
    };
    const measured = (p: null | ScorePart[]): null | number => (p === null ? null : scoreOf(p));
    const details: ScoreDetails = {
      activity: scoreOf(parts.activity),
      community: measured(parts.community),
      documentation: scoreOf(parts.documentation),
      maintenance: measured(parts.maintenance),
      popularity: scoreOf(parts.popularity),
    };

    // Unknown is not bad: unmeasurable categories are left out and the
    // total is scaled over the measurable ones (identical when all are measurable)
    const scores = Object.values(details).filter((score): score is number => score !== null);
    const categoriesTotal =
      scores.length === 0
        ? 0
        : (scores.reduce((sum, score) => sum + score, 0) / (scores.length * CATEGORY_MAX)) * 100;

    // Community and maintenance describe the whole history: scale the total
    // down for projects without pushes for a long time, or archived
    const factor = inactivityFactor(this.data.daysSinceLastUpdate, this.data.archived ?? false);

    return {
      details,
      inactivityFactor: factor,
      parts: {
        ...parts,
        community: parts.community ?? [],
        maintenance: parts.maintenance ?? [],
      },
      total: (categoriesTotal * factor).toFixed(2),
    };
  }

  private activityParts(): ScorePart[] {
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

    const ago = days === 1 ? '1 day ago' : `${count(days)} days ago`;
    const recency = part(`Last commit ${ago}`, base, decay[0][1]);
    // Without the commit list, judge on commit recency alone
    if (this.data.recentCommitsUnavailable) return [recency];

    const commits = this.data.recentCommits;
    return [
      recency,
      part(
        `Commits in the last 30 days (${count(commits)})`,
        clamp(commits / recentCommitsPerPoint, 0, recentCommitsCap),
        recentCommitsCap
      ),
    ];
  }

  /** null when not measurable: GitHub did not return the contributors list */
  private communityParts(): null | ScorePart[] {
    if (this.data.contributorsUnavailable) return null;
    const c = SCORING.community;
    const { busFactor, contributorsCount, forks } = this.data;
    return [
      part(
        `Contributors (${count(contributorsCount)})`,
        logScore(contributorsCount, c.contributorsLogFactor, c.contributorsCap),
        c.contributorsCap
      ),
      part(`Forks (${count(forks)})`, logScore(forks, c.forksLogFactor, c.forksCap), c.forksCap),
      part(
        `Bus factor (${count(busFactor)})`,
        clamp((busFactor - 1) * c.busFactorPerLevel, 0, c.busFactorCap),
        c.busFactorCap
      ),
    ];
  }

  /** Files for contributors (CONTRIBUTING 2, code of conduct 1, templates 1); null when unknown */
  private contributorDocsPart(): null | ScorePart {
    const files = this.data.contributorFiles;
    if (!files) return null;
    const found = [
      files.contributing ? 'contributing guide' : null,
      files.codeOfConduct ? 'code of conduct' : null,
      files.issueTemplate || files.pullRequestTemplate ? 'templates' : null,
    ].filter((name): name is string => name !== null);
    const points =
      (files.contributing ? 2 : 0) +
      (files.codeOfConduct ? 1 : 0) +
      (files.issueTemplate || files.pullRequestTemplate ? 1 : 0);
    return part(
      found.length === 0 ? 'No contributor files' : `Contributor files: ${found.join(', ')}`,
      points,
      SCORING.documentation.contributorsCap
    );
  }

  private descriptionPart(): ScorePart {
    const d = SCORING.documentation;
    const length = this.data.description?.trim().length ?? 0;
    return part(
      length === 0 ? 'No description' : 'Description',
      clamp(length / d.descriptionFull, 0, 1) * d.descriptionCap,
      d.descriptionCap
    );
  }

  /**
   * A README, then usage documentation (a substantial README or a documentation site),
   * a description and contributor files. An unknown README or unknown contributor
   * files are left out.
   */
  private documentationParts(): ScorePart[] {
    const d = SCORING.documentation;
    const { hasReadme, readmeLength, readmeUnavailable, readmeWords } = this.data;
    const hasSite = this.data.hasDocumentationSite ?? this.data.hasWebsite;
    const contributors = this.contributorDocsPart();
    const rest = [this.descriptionPart(), ...(contributors ? [contributors] : [])];

    if (readmeUnavailable) {
      return [
        part(
          hasSite ? 'Documentation site' : 'No documentation site',
          hasSite ? d.usageCap : 0,
          d.usageCap
        ),
        ...rest,
      ];
    }

    const substance = !hasReadme
      ? 0
      : readmeWords !== undefined
        ? clamp((readmeWords - d.readmeWordsMin) / (d.readmeWordsFull - d.readmeWordsMin), 0, 1)
        : clamp((readmeLength - d.readmeBytesMin) / (d.readmeBytesFull - d.readmeBytesMin), 0, 1);
    // A documentation site earns the full usage points, as a detailed README does
    const usage = hasSite
      ? part('Documentation site', d.usageCap, d.usageCap)
      : part(this.readmeUsageLabel(), substance * d.usageCap, d.usageCap);

    return [
      part(hasReadme ? 'README' : 'No README', hasReadme ? d.readmeCap : 0, d.readmeCap),
      usage,
      ...rest,
    ];
  }

  /**
   * Maintenance reflects how issues and contributions are handled.
   * Commit recency is intentionally excluded: it is already part of activity.
   * Unknown rates (no data) are left out; with neither issue nor pull request
   * data the category is not measurable (null).
   */
  private maintenanceParts(): null | ScorePart[] {
    const m = SCORING.maintenance;
    const rates = [
      {
        cap: m.issueResolutionCap,
        count: this.data.issuesCount,
        label: 'Issues closed',
        rate: parseRate(this.data.issueResolutionRate),
      },
      {
        cap: m.prMergeCap,
        count: this.data.prsClosedCount,
        label: 'Pull requests merged',
        rate: parseRate(this.data.prMergeRate),
      },
    ].filter((r): r is typeof r & { rate: number } => r.rate !== null);

    if (rates.length === 0) return null;

    return [
      ...rates.map(r => {
        const of = r.count === undefined ? '' : ` of ${count(r.count)}`;
        const adjusted = sampleAdjusted(r.rate, r.count) ?? r.rate;
        return part(`${r.label} (${Math.round(r.rate)}%${of})`, (adjusted / 100) * r.cap, r.cap);
      }),
      part(
        this.data.license ? 'License' : 'No license',
        this.data.license ? m.licenseBonus : 0,
        m.licenseBonus
      ),
    ];
  }

  private popularityParts(): ScorePart[] {
    const { stars } = this.data;
    return [
      part(
        `Stars (${count(stars)})`,
        logScore(stars, SCORING.popularity.logFactor, CATEGORY_MAX),
        CATEGORY_MAX
      ),
    ];
  }

  private readmeUsageLabel(): string {
    const { hasReadme, readmeWords } = this.data;
    if (!hasReadme) return 'No README or documentation site';
    return readmeWords === undefined
      ? 'README, no documentation site'
      : `README of ${count(readmeWords)} words, no documentation site`;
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
