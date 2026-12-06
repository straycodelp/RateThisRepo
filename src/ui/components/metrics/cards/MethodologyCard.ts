import { type ScoreCategory, type ScoreWeighting } from '@/interfaces/analysis.interface';

import { CollapsibleCard } from '../CollapsibleCard';

/** Share of each category with the default weights when nothing else is known */
const EQUAL_SHARE = 20;

/** What each category is computed from (keep in sync with ScoreCalculator) */
const CATEGORY_METHODOLOGY: Array<{ description: string; name: string }> = [
  {
    description: 'Stars, on a logarithmic scale (full marks around 100,000).',
    name: 'Popularity',
  },
  {
    description:
      'How recently code was committed on the default branch, plus the number of commits in the last 30 days.',
    name: 'Activity',
  },
  {
    description:
      'Number of contributors, forks, and bus factor (how many people do most of the work).',
    name: 'Community',
  },
  {
    description:
      'Share of issues that were closed, share of closed pull requests that were merged (including those of the maintainers and bots), and whether the project has a license. With only a few issues or pull requests, rates are moved towards a typical value.',
    name: 'Maintenance',
  },
  {
    description:
      'A README, then usage documentation: a README with at least 400 words of prose (badges, code and links left out) or a documentation site; a stated purpose (the repository description); and files for contributors (contributing guide, code of conduct, issue or pull request templates).',
    name: 'Documentation',
  },
];

/**
 * Card for displaying the scoring methodology
 */
export class MethodologyCard {
  private card: CollapsibleCard;

  /**
   * Create a new methodology card
   * @param categories Category scores of the displayed analysis (with their weights)
   * @param weighting The weights the score was computed with
   */
  constructor(categories: ScoreCategory[] = [], weighting?: ScoreWeighting) {
    const contentElement = this.createMethodologyContent(categories, weighting);

    this.card = new CollapsibleCard(
      'Scoring Methodology',
      contentElement,
      'lightbulb',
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

  private createCategoryList(scoredCategories: ScoreCategory[]): HTMLElement {
    const list = document.createElement('ul');
    list.className = 'space-y-2 pl-5 list-disc';

    for (const category of CATEGORY_METHODOLOGY) {
      const item = document.createElement('li');
      item.className = 'text-gray-800';

      const title = document.createElement('strong');
      title.className = 'font-medium';
      title.textContent = `${category.name} (${shareLabel(scoredCategories, category.name)})`;
      item.appendChild(title);

      const description = document.createElement('span');
      description.textContent = ` - ${category.description}`;
      item.appendChild(description);

      list.appendChild(item);
    }

    return list;
  }

  private createMethodologyContent(
    scoredCategories: ScoreCategory[],
    weighting?: ScoreWeighting
  ): HTMLElement {
    const content = document.createElement('div');
    content.className = 'space-y-4 text-black';

    const overview = document.createElement('p');
    overview.className = 'text-gray-800';
    overview.textContent = overviewText(scoredCategories, weighting);
    content.appendChild(overview);

    content.appendChild(this.createCategoryList(scoredCategories));

    const disclaimer = document.createElement('p');
    disclaimer.className = 'italic text-gray-600 mt-4';
    disclaimer.textContent =
      "Note: This scoring system provides a quantitative assessment based on publicly available repository metrics. While it offers valuable insights into a repository's quality, it should be considered alongside qualitative factors like code quality, test coverage, and specific project goals.";
    content.appendChild(disclaimer);

    return content;
  }
}

function isMeasurable(category: ScoreCategory): boolean {
  return Number.isFinite(parseFloat(category.score));
}

function overviewText(categories: ScoreCategory[], weighting?: ScoreWeighting): string {
  const isWeighted = weighting !== undefined && !weighting.isDefault;
  const hasUnmeasurable = categories.some(category => !isMeasurable(category));

  return [
    'RateThisRepo scores five dimensions from 0 to 20 each; the total is out of 100.',
    isWeighted
      ? `It uses your category weights ("${weighting.label}").`
      : 'With the default weights, every measurable category counts equally.',
    hasUnmeasurable
      ? 'Categories without data are left out and the total is computed on the others.'
      : '',
    'Popularity and community measure size and adoption: with the default weights they make up 40% of the total, so small, well-kept projects score lower than large ones.',
    'Weights can be changed in the extension options.',
    'Projects without code changes for over a year are scaled down progressively (down to half the score after two years, or immediately when archived): their history no longer reflects their current state.',
    'Forks are compared with the original: a copy without commits of its own is not rated, and the contributors of a fork include those of the original.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** "25%", or "not measurable" for a category without data */
function shareLabel(categories: ScoreCategory[], name: string): string {
  const category = categories.find(c => c.name === name);
  if (category && !isMeasurable(category)) return 'not measurable';
  return `${category?.weight ?? EQUAL_SHARE}%`;
}
