import { type ScoreCategory, type ScorePart } from '@/interfaces/analysis.interface';
import { element } from '@/ui/helpers/dom';
import { IconHelper } from '@/ui/helpers/IconHelper';
import { scoreStatus, setMeter, shownScore } from '@/ui/helpers/score-format';
import { combineClasses } from '@/ui/styles/button-animations';
import { debugLog } from '@/utils/debug';

/** Share of each category with the default (equal) weights */
const EQUAL_SHARE = 20;

/** Points of a category */
const CATEGORY_MAX = 20;

const BAR_COLORS = { error: 'bg-red-500', success: 'bg-green-500', warning: 'bg-yellow-500' };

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
   * Add a single category row: name and score, bar, description and the parts of the score
   * @param category Category data
   * @param showShare Whether to show the category's share of the total
   */
  private addCategoryRow(category: ScoreCategory, showShare: boolean): void {
    const shown = shownScore(category.score);
    const row = element('div', 'mb-6');

    const heading = element('div', 'flex justify-between items-center mb-1');
    heading.appendChild(element('div', 'font-semibold text-black', category.name));
    const scoreValue = element(
      'div',
      'text-black font-medium',
      shown === null ? 'Not measurable' : `${shown}/${CATEGORY_MAX}`
    );
    if (showShare && category.weight !== undefined) {
      scoreValue.appendChild(
        element('span', 'ml-2 text-xs font-normal text-gray-600', `${category.weight}% of total`)
      );
    }
    heading.appendChild(scoreValue);
    row.appendChild(heading);

    const barContainer = element('div', 'w-full h-4 bg-gray-200 rounded overflow-hidden mb-2');
    const bar = element(
      'div',
      combineClasses(
        [
          shown === null ? 'bg-gray-400' : BAR_COLORS[scoreStatus(shown, CATEGORY_MAX)],
          'h-full',
          'rounded',
          'transition-all',
          'duration-300',
        ],
        []
      )
    );
    bar.style.width = `${shown === null ? 0 : (shown / CATEGORY_MAX) * 100}%`;
    if (shown !== null) setMeter(barContainer, category.name, shown, CATEGORY_MAX);
    barContainer.appendChild(bar);
    row.appendChild(barContainer);

    row.appendChild(
      element(
        'div',
        'text-gray-700 text-sm',
        category.description || this.getCategoryDefaultDescription(category.name)
      )
    );
    if (shown !== null && category.parts?.length) row.appendChild(partsList(category.parts));

    this.container.appendChild(row);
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
        'Based on the README, a documentation site, the description and contributor files',
      Maintenance: 'Based on issue resolution, PR handling, and licensing',
      Popularity: 'Based on star count and community adoption',
    };

    return descriptions[categoryName] || 'Score based on repository metrics';
  }
}

/**
 * The parts of a score ("License: 4/4"), noting when unknown parts were left out
 * and the known ones scaled to 20
 */
function partsList(parts: ScorePart[]): HTMLElement {
  const container = element('div', 'mt-2 text-sm text-gray-700');
  const list = element('ul', 'list-disc pl-5 space-y-0.5');
  for (const part of parts) {
    list.appendChild(element('li', '', `${part.label}: ${Math.round(part.points)}/${part.max}`));
  }
  container.appendChild(list);
  const max = parts.reduce((sum, part) => sum + part.max, 0);
  if (max < CATEGORY_MAX) {
    container.appendChild(
      element(
        'p',
        'mt-1 text-xs text-gray-600',
        `Parts without data are left out; the rest is scaled to ${CATEGORY_MAX}.`
      )
    );
  }
  return container;
}
