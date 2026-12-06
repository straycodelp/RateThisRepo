import { type AnalysisResult } from '@/interfaces/analysis.interface';

/** Shared by the panel and the popup, so both show the same verdicts */

/** true = good, false = a weakness, null = neither (unknown, or not a defect) */
export type IndicatorStatus = boolean | null;

/** Unknown (null) when the Activity category could not be measured */
export function activityStatus(data: AnalysisResult): IndicatorStatus {
  return categoryMeasured(data, 'Activity') ? data.isActive : null;
}

/** Unknown (null) when the Community category could not be measured */
export function communityStatus(data: AnalysisResult): IndicatorStatus {
  return categoryMeasured(data, 'Community') ? data.hasCommunity : null;
}

/** Unknown (null) when the Documentation category could not be measured */
export function documentationStatus(data: AnalysisResult): IndicatorStatus {
  return categoryMeasured(data, 'Documentation') ? data.isWellDocumented : null;
}

/** Whole numbers with thousands separators ("12,345"), in the UI's language */
export function formatCount(value: number): string {
  return Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '0';
}

/** Unknown (null) when the Maintenance category could not be measured */
export function maintenanceStatus(data: AnalysisResult): IndicatorStatus {
  return categoryMeasured(data, 'Maintenance') ? data.isWellMaintained : null;
}

/**
 * Few stars is not a defect (new, niche or internal projects): it is only
 * shown as a strength when the repository is popular
 */
export function popularityStatus(data: AnalysisResult): IndicatorStatus {
  return data.isPopular ? true : null;
}

/** Analyses without the category (older versions) count as measured */
function categoryMeasured(data: AnalysisResult, name: string): boolean {
  const score = data.categories.find(c => c.name === name)?.score;
  return score === undefined || Number.isFinite(parseFloat(score));
}
