import { type ScoreCategory } from '@/interfaces/analysis.interface';
import { element } from '@/ui/helpers/dom';
import { IconHelper } from '@/ui/helpers/IconHelper';
import { combineClasses } from '@/ui/styles/button-animations';
import { debugLog } from '@/utils/debug';

/** Share of each category with the default (equal) weights */
const EQUAL_SHARE = 20;

/**
 * Panel for displaying category scores with progress bars
 */
export class CategoryScoresPanel {
  private container: HTMLElement;

  /**
   * Create a new category scores panel
   */
  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'mt-6';
  }

  /**
   * Get the container element
   * @returns The container DOM element
   */
  public getElement(): HTMLElement {
    return this.container;
  }

  /**
   * Set category data
   * @param categories Score categories data
   */
  public setData(categories: ScoreCategory[]): void {
    debugLog('ui', 'CategoryScoresPanel setting data', categories);

    this.container.replaceChildren();

    const header = document.createElement('h3');
    header.className = 'flex items-center text-lg font-semibold mb-4 text-gray-800';
    header.append(IconHelper.createSvgIcon('graph'), element('span', 'ml-2', 'Detailed Scores'));
    this.container.appendChild(header);

    // With non-default weights, show every category's share of the total
    const showShares = categories.some(c => c.weight !== undefined && c.weight !== EQUAL_SHARE);

    categories.forEach(category => {
      this.addCategoryRow(category, showShares);
    });
  }

  /**
   * Add a single category row with score visualization
   * @param category Category data
   */
  private addCategoryRow(category: ScoreCategory, showShare: boolean): void {
    const scoreRow = document.createElement('div');
    scoreRow.className = 'mb-3';

    const nameScoreContainer = document.createElement('div');
    nameScoreContainer.className = 'flex justify-between items-center mb-1';

    const nameElement = document.createElement('div');
    nameElement.className = 'font-semibold text-black';
    nameElement.textContent = category.name;
    nameScoreContainer.appendChild(nameElement);

    const scoreValue = document.createElement('div');
    scoreValue.className = 'text-black font-medium';
    const measurable = Number.isFinite(parseFloat(category.score));
    scoreValue.textContent = measurable ? `${category.score}/20` : 'Not measurable';

    if (showShare && category.weight !== undefined) {
      const share = document.createElement('span');
      share.className = 'ml-2 text-xs font-normal text-gray-600';
      share.textContent = `${category.weight}% of total`;
      scoreValue.appendChild(share);
    }
    nameScoreContainer.appendChild(scoreValue);

    scoreRow.appendChild(nameScoreContainer);

    const barContainer = document.createElement('div');
    barContainer.className = 'w-full h-4 bg-gray-200 rounded overflow-hidden mb-2';

    const percent = measurable ? (parseFloat(category.score) / 20) * 100 : 0;

    const bar = document.createElement('div');

    let bgColorClass = 'bg-red-500'; // Default for low scores
    if (percent >= 80) {
      bgColorClass = 'bg-green-500';
    } else if (percent >= 60) {
      bgColorClass = 'bg-yellow-500';
    }

    bar.className = combineClasses(
      [bgColorClass, 'h-full', 'rounded', 'transition-all', 'duration-300'],
      [] // No custom classes needed
    );

    bar.style.width = `${percent}%`;

    barContainer.appendChild(bar);
    scoreRow.appendChild(barContainer);

    const scoreDesc = document.createElement('div');
    scoreDesc.className = 'text-gray-700 text-sm';
    scoreDesc.textContent =
      category.description || this.getCategoryDefaultDescription(category.name);

    this.container.appendChild(scoreRow);
    this.container.appendChild(scoreDesc);

    const spacer = document.createElement('div');
    spacer.className = 'mb-6';
    this.container.appendChild(spacer);
  }

  /**
   * Get a default description for a category if none is provided
   * @param categoryName Category name
   * @returns Default description text
   */
  private getCategoryDefaultDescription(categoryName: string): string {
    const descriptions: Record<string, string> = {
      Activity: 'Based on recency of updates and development pace',
      Community: 'Based on contributor count, forks, and bus factor',
      Documentation:
        'Based on README quality, website/wiki presence, and overall project documentation',
      Maintenance: 'Based on issue resolution, PR handling, and licensing',
      Popularity: 'Based on star count and community adoption',
    };

    return descriptions[categoryName] || 'Score based on repository metrics';
  }
}
