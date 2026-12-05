import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { type CommunityFiles } from '@/interfaces/snapshot.interface';
import { formatCount } from '@/ui/helpers/indicator-status';

import { CollapsibleCard } from '../CollapsibleCard';

/**
 * Card for displaying advanced repository metrics
 */
export class AdvancedMetricsCard {
  private card: CollapsibleCard;

  /**
   * Create a new advanced metrics card
   * @param data Analysis result data
   */
  constructor(data: AnalysisResult) {
    const tableElement = this.createMetricsTable(data);

    this.card = new CollapsibleCard(
      'Advanced Metrics',
      tableElement,
      'code',
      true // collapsed by default
    );
  }

  /**
   * Get the card element
   * @returns The card DOM element
   */
  public getElement(): HTMLElement {
    return this.card.getElement();
  }

  /**
   * Create the metrics table element
   * @param data Analysis result data
   * @returns Table element with all metrics
   */
  private createMetricsTable(data: AnalysisResult): HTMLElement {
    const tableContainer = document.createElement('div');
    tableContainer.className = 'w-full text-black';

    const table = document.createElement('table');
    table.className = 'w-full border-collapse';

    const advancedMetrics: Array<[label: string, value: string]> = [
      ['Issue Resolution Rate', data.metrics.issueResolutionRate || 'N/A'],
      ['PR Merge Rate', data.metrics.prMergeRate || 'N/A'],
      [
        'Recent Commits',
        data.metrics.recentCommits !== undefined ? String(data.metrics.recentCommits) : 'N/A',
      ],
      ['Bus Factor', data.metrics.busFactor !== undefined ? String(data.metrics.busFactor) : 'N/A'],
      ['Avg Issues Per Month', data.metrics.avgIssuesPerMonth || 'N/A'],
      [
        'Avg Release Frequency',
        data.metrics.avgReleaseFrequency ? `${data.metrics.avgReleaseFrequency} days` : 'N/A',
      ],
      [
        'README',
        !data.hasReadme
          ? 'No README'
          : data.readmeWords === undefined
            ? this.getReadmeQualityLabel(data.readmeLength)
            : `${formatCount(data.readmeWords)} words`,
      ],
      ['Documentation Site', data.hasWebsite ? 'Yes' : 'No'],
      [
        'Contributor Docs',
        data.contributorFiles ? contributorDocsLabel(data.contributorFiles) : 'Unknown',
      ],
    ];

    advancedMetrics.forEach(([key, value], index) => {
      const row = document.createElement('tr');
      row.className = index % 2 === 0 ? 'bg-white' : 'bg-gray-50';

      const keyCell = document.createElement('td');
      keyCell.className = 'py-2 px-3 font-medium text-gray-900 w-2/5';
      keyCell.textContent = key;

      const valueCell = document.createElement('td');
      valueCell.className = 'py-2 px-3 text-gray-700';
      valueCell.textContent = value;

      row.appendChild(keyCell);
      row.appendChild(valueCell);
      table.appendChild(row);
    });

    tableContainer.appendChild(table);
    return tableContainer;
  }

  /**
   * Get a qualitative label for README length
   * @param length README length in characters
   * @returns Quality label string
   */
  private getReadmeQualityLabel(length: number): string {
    if (length > 3000) return 'Comprehensive (Excellent)';
    if (length > 1000) return 'Detailed (Good)';
    if (length > 500) return 'Adequate';
    if (length > 300) return 'Basic';
    return 'Minimal';
  }
}

/** "Contributing guide, code of conduct, templates", or "None" */
function contributorDocsLabel(files: CommunityFiles): string {
  const present = [
    files.contributing ? 'contributing guide' : null,
    files.codeOfConduct ? 'code of conduct' : null,
    files.issueTemplate || files.pullRequestTemplate ? 'templates' : null,
  ].filter(Boolean);
  if (present.length === 0) return 'None';
  const text = present.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
