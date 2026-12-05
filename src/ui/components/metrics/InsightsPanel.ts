import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { IconHelper } from '@/ui/helpers/IconHelper';
import { shownScore } from '@/ui/helpers/score-format';
import { debugLog } from '@/utils/debug';

/**
 * Panel for displaying strengths and improvement recommendations
 */
export class InsightsPanel {
  private container: HTMLElement;

  /**
   * Create a new insights panel
   */
  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'mt-8';
  }

  /**
   * Get the container element
   * @returns The container DOM element
   */
  public getElement(): HTMLElement {
    return this.container;
  }

  /**
   * Set insights data
   * @param data Analysis result data
   */
  public setData(data: AnalysisResult): void {
    this.container.replaceChildren();

    const header = document.createElement('h3');
    header.className = 'flex items-center text-lg font-semibold mb-4 text-black';

    const headerContent = document.createElement('span');
    headerContent.className = 'ml-2';
    headerContent.textContent = 'Key Insights';

    header.append(IconHelper.createSvgIcon('lightbulb'), headerContent);

    this.container.appendChild(header);

    debugLog('ui', 'Strengths count:', (data.strengths || []).length);
    debugLog('ui', 'Recommendations count:', (data.recommendations || []).length);

    const insightsContainer = document.createElement('div');
    insightsContainer.className = 'flex flex-col md:flex-row gap-4';

    insightsContainer.appendChild(this.createStrengthsColumn(data.strengths || []));

    if (data.recommendations && data.recommendations.length > 0) {
      insightsContainer.appendChild(this.createImprovementsColumn(data.recommendations));
    } else if (parseFloat(data.score) >= 80) {
      // For high-scoring repositories with no recommendations, show a positive message
      insightsContainer.appendChild(this.createPositiveFeedbackColumn());
    } else {
      // No specific recommendations but not a high score
      // Provide some data-driven insights based on the metrics
      insightsContainer.appendChild(this.createDataDrivenInsightsColumn(data));
    }

    this.container.appendChild(insightsContainer);
  }

  /**
   * Create a column with data-driven insights based on repository metrics
   * @param data Analysis result data
   * @returns Insights column element
   */
  private createDataDrivenInsightsColumn(data: AnalysisResult): HTMLElement {
    const column = document.createElement('div');
    column.className = 'flex-1';

    const card = document.createElement('div');
    card.className = 'bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden';

    const header = document.createElement('div');
    header.className = 'flex items-center px-4 py-3 bg-yellow-50 border-b border-gray-200';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'text-yellow-600 mr-2';
    iconSpan.replaceChildren(IconHelper.createSvgIcon('warning'));

    const headerText = document.createElement('span');
    headerText.className = 'font-medium text-black';
    headerText.textContent = 'Points to consider';

    header.appendChild(iconSpan);
    header.appendChild(headerText);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'px-4 py-3 text-black';

    const description = document.createElement('p');
    description.className = 'mb-3 text-gray-700';
    description.textContent =
      'No clear weaknesses were found. These are the relatively weaker points:';
    body.appendChild(description);

    const insights = this.generateDataDrivenInsights(data);

    const list = document.createElement('ul');
    list.className = 'list-disc pl-5 space-y-2';

    insights.forEach(insight => {
      const item = document.createElement('li');
      item.className = 'text-gray-800';
      item.textContent = insight;
      list.appendChild(item);
    });

    body.appendChild(list);
    card.appendChild(body);
    column.appendChild(card);

    return column;
  }

  /**
   * Create improvements column
   * @param recommendations Array of improvement recommendations
   * @returns Improvements column element
   */
  private createImprovementsColumn(recommendations: string[]): HTMLElement {
    const improvementsColumn = document.createElement('div');
    improvementsColumn.className = 'flex-1';

    const improvementsCard = document.createElement('div');
    improvementsCard.className =
      'bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden';

    const improvementsHeader = document.createElement('div');
    improvementsHeader.className =
      'flex items-center px-4 py-3 bg-yellow-50 border-b border-gray-200';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'text-yellow-600 mr-2';
    iconSpan.replaceChildren(IconHelper.createSvgIcon('warning'));

    const headerText = document.createElement('span');
    headerText.className = 'font-medium text-black';
    headerText.textContent = 'Areas for Improvement';

    improvementsHeader.appendChild(iconSpan);
    improvementsHeader.appendChild(headerText);
    improvementsCard.appendChild(improvementsHeader);

    const improvementsBody = document.createElement('div');
    improvementsBody.className = 'px-4 py-3 text-black';

    const description = document.createElement('p');
    description.className = 'mb-3 text-gray-700';
    description.textContent =
      'These points lower the quality score or deserve a check before relying on the project:';
    improvementsBody.appendChild(description);

    const improvementsList = document.createElement('ul');
    improvementsList.className = 'list-disc pl-5 space-y-2';

    debugLog('ui', 'Creating improvements list with:', recommendations);

    recommendations.forEach(rec => {
      debugLog('ui', 'Adding recommendation:', rec);
      const item = document.createElement('li');
      item.className = 'text-gray-800';
      item.textContent = rec;
      improvementsList.appendChild(item);
    });

    improvementsBody.appendChild(improvementsList);
    improvementsCard.appendChild(improvementsBody);
    improvementsColumn.appendChild(improvementsCard);

    return improvementsColumn;
  }

  /**
   * Create a positive feedback column for high-scoring repositories with no issues
   * @returns Positive feedback column element
   */
  private createPositiveFeedbackColumn(): HTMLElement {
    const column = document.createElement('div');
    column.className = 'flex-1';

    const card = document.createElement('div');
    card.className = 'bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden';

    const header = document.createElement('div');
    header.className = 'flex items-center px-4 py-3 bg-blue-50 border-b border-gray-200';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'text-blue-600 mr-2';
    iconSpan.replaceChildren(IconHelper.createSvgIcon('check'));

    const headerText = document.createElement('span');
    headerText.className = 'font-medium text-black';
    headerText.textContent = 'Excellent Repository';

    header.appendChild(iconSpan);
    header.appendChild(headerText);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'px-4 py-3 text-black';

    const content = document.createElement('p');
    content.className = 'text-gray-800';
    content.textContent =
      '🏆 No weaknesses found: the repository meets every check of the analysis.';

    body.appendChild(content);
    card.appendChild(body);
    column.appendChild(card);

    return column;
  }

  /**
   * Create strengths column
   * @param strengths Array of strength messages
   * @returns Strengths column element
   */
  private createStrengthsColumn(strengths: string[]): HTMLElement {
    const strengthsColumn = document.createElement('div');
    strengthsColumn.className = 'flex-1';

    const strengthsCard = document.createElement('div');
    strengthsCard.className =
      'bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden';

    const strengthsHeader = document.createElement('div');
    strengthsHeader.className = 'flex items-center px-4 py-3 bg-green-50 border-b border-gray-200';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'text-green-600 mr-2';
    iconSpan.replaceChildren(IconHelper.createSvgIcon('check'));

    const headerText = document.createElement('span');
    headerText.className = 'font-medium text-black';
    headerText.textContent = 'Strengths';

    strengthsHeader.appendChild(iconSpan);
    strengthsHeader.appendChild(headerText);
    strengthsCard.appendChild(strengthsHeader);

    const strengthsBody = document.createElement('div');
    strengthsBody.className = 'px-4 py-3 text-black';

    const description = document.createElement('p');
    description.className = 'mb-3 text-gray-700';
    description.textContent = 'These positive aspects contribute to the quality score:';
    strengthsBody.appendChild(description);

    const strengthsList = document.createElement('ul');
    strengthsList.className = 'list-disc pl-5 space-y-2';

    const displayStrengths =
      strengths.length > 0
        ? strengths
        : ['⚠️ No notable strengths were identified during analysis'];

    debugLog('ui', 'Creating strengths list with:', displayStrengths);

    displayStrengths.forEach(strength => {
      debugLog('ui', 'Adding strength:', strength);
      const item = document.createElement('li');
      item.className = 'text-gray-800';
      item.textContent = strength;
      strengthsList.appendChild(item);
    });

    strengthsBody.appendChild(strengthsList);
    strengthsCard.appendChild(strengthsBody);
    strengthsColumn.appendChild(strengthsCard);

    return strengthsColumn;
  }

  /**
   * Generate data-driven insights based on repository metrics
   * @param data Repository analysis data
   * @returns Array of insight messages
   */
  private generateDataDrivenInsights(data: AnalysisResult): string[] {
    const insights: string[] = [];
    const scoreDetails = data.categories;

    const sortedCategories = scoreDetails
      .filter(category => Number.isFinite(parseFloat(category.score)))
      .sort((a, b) => parseFloat(a.score) - parseFloat(b.score));

    const lowestCategory = sortedCategories[0];
    if (lowestCategory) {
      // Category scores are out of 20: compare as a percentage
      const score = (parseFloat(lowestCategory.score) / 20) * 100;
      const shown = shownScore(lowestCategory.score);

      if (score < 50) {
        insights.push(
          `📊 ${lowestCategory.name} is the weakest category (${shown}/20) and lowers the overall score the most`
        );
      } else if (score < 70) {
        insights.push(`📊 ${lowestCategory.name} is the weakest category (${shown}/20)`);
      }
    }

    if (!data.hasWebsite) {
      insights.push('🌐 No documentation site: documentation lives on GitHub only');
    }

    const communityMeasured = Number.isFinite(
      parseFloat(data.categories.find(c => c.name === 'Community')?.score ?? '0')
    );
    if (communityMeasured && data.metrics.contributors === 1) {
      insights.push('👥 A single contributor: the project depends on one person');
    }

    if (data.metrics.daysSinceLastUpdate > 30 && data.metrics.daysSinceLastUpdate < 90) {
      insights.push('⏱️ Activity has slowed: no code changes in the last month');
    }

    if (data.hasReadme && (data.readmeWords ?? data.readmeLength / 5) < 200) {
      insights.push('📝 The README is fairly short (under 200 words)');
    }

    if (data.metrics.releaseCount === 0) {
      insights.push(
        '🏷️ No GitHub releases: versions may be published only as tags or on a package registry'
      );
    }

    // Issues and PRs
    if (
      data.metrics.openIssues > 5 &&
      data.metrics.issueResolutionRate !== 'N/A' &&
      parseFloat(data.metrics.issueResolutionRate) < 70
    ) {
      insights.push('🔍 Under 70% of issues are closed, with several still open');
    }

    if (insights.length === 0) {
      insights.push('📈 No category stands out as weak');
    }

    return insights;
  }
}
