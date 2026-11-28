import { type ScoreCategory, type ScoreWeighting } from '@/interfaces/analysis.interface';

import { CollapsibleCard } from '../CollapsibleCard';

const EQUAL_SHARE = 20;

/**
 * Card for displaying the scoring methodology
 */
export class MethodologyCard {
  private card: CollapsibleCard;

  /**
   * Create a new methodology card
   */
  constructor(categories: ScoreCategory[] = [], weighting?: ScoreWeighting) {
    // Create methodology content
    const contentElement = this.createMethodologyContent(categories, weighting);

    // Create the collapsible card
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

  /**
   * Create the methodology content element
   * @returns Content element with methodology description
   */
  private createMethodologyContent(
    scoredCategories: ScoreCategory[],
    weighting?: ScoreWeighting
  ): HTMLElement {
    const shareOf = (name: string): number =>
      scoredCategories.find(c => c.name === name)?.weight ?? EQUAL_SHARE;
    const isWeighted = weighting !== undefined && !weighting.isDefault;

    // Create container with Tailwind classes
    const content = document.createElement('div');
    content.className = 'space-y-4 text-black';

    // Add methodology description with Tailwind classes
    const overview = document.createElement('p');
    overview.className = 'text-gray-800';
    overview.textContent = isWeighted
      ? `RateThisRepo scores each of five dimensions from 0 to 20. The total is out of 100 and uses your category weights ("${weighting.label}"), which you can change in the extension options.`
      : 'RateThisRepo scores each of five dimensions from 0 to 20; with the default weights each category contributes equally to the total out of 100. Weights can be changed in the extension options.';
    content.appendChild(overview);

    // Create categories list with Tailwind classes
    const categoriesList = document.createElement('ul');
    categoriesList.className = 'space-y-2 pl-5 list-disc';

    // Define the methodology for each category
    const categories = [
      {
        description: 'Based on stars and fork counts, measuring community adoption and interest.',
        name: 'Popularity',
      },
      {
        description:
          'Evaluates recency of updates, commit frequency, and ongoing development pace.',
        name: 'Activity',
      },
      {
        description:
          'Assesses contributor count, fork usage, and bus factor (knowledge distribution).',
        name: 'Community',
      },
      {
        description: 'Measures issue resolution rate, PR handling efficiency, and project health.',
        name: 'Maintenance',
      },
      {
        description:
          'Evaluates README quality, Wiki presence, website availability, and description completeness.',
        name: 'Documentation',
      },
    ];

    // Add each category to the list with Tailwind classes
    categories.forEach(category => {
      const item = document.createElement('li');
      item.className = 'text-gray-800';

      const title = document.createElement('strong');
      title.className = 'font-medium';
      title.textContent = `${category.name} (${shareOf(category.name)}%)`;
      item.appendChild(title);

      const description = document.createElement('span');
      description.textContent = ` - ${category.description}`;
      item.appendChild(description);

      categoriesList.appendChild(item);
    });

    content.appendChild(categoriesList);

    // Add disclaimer with Tailwind classes
    const disclaimer = document.createElement('p');
    disclaimer.className = 'italic text-gray-600 mt-4';
    disclaimer.innerHTML = `
      Note: This scoring system provides a quantitative assessment based on publicly available
      repository metrics. While it offers valuable insights into a repository's quality, it
      should be considered alongside qualitative factors like code quality, test coverage,
      and specific project goals.
    `;
    content.appendChild(disclaimer);

    return content;
  }
}
