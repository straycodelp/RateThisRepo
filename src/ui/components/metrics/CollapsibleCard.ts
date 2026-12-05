import { IconHelper } from '@/ui/helpers/IconHelper';
import { combineClasses } from '@/ui/styles/button-animations';
import { errorLog } from '@/utils/debug';

/** Numbers the cards' content ids, unique within the page */
let nextCardId = 0;

/**
 * Reusable collapsible card component
 */
export class CollapsibleCard {
  private body: HTMLElement;
  private chevron: HTMLElement;
  private element: HTMLElement;
  private header: HTMLElement;
  private iconSpan: HTMLElement;
  private isCollapsed: boolean = false;
  private titleContainer: HTMLElement;
  private titleText: HTMLElement;

  /**
   * Create a new collapsible card
   * @param title Title of the card
   * @param content HTML content to display in the card
   * @param icon Icon to display next to the title
   * @param isCollapsedByDefault Whether the card should be collapsed by default
   */
  constructor(
    title: string,
    content: HTMLElement,
    icon: string, // Use string type to match IconHelper's public methods
    isCollapsedByDefault: boolean = false
  ) {
    this.isCollapsed = isCollapsedByDefault;

    this.element = document.createElement('div');
    this.element.className =
      'bg-white rounded-lg border border-gray-200 shadow-sm mb-4 overflow-hidden';

    // A button: reachable with Tab, toggled with Enter or Space
    this.header = document.createElement('button');
    this.header.setAttribute('type', 'button');
    this.header.className = combineClasses(
      [
        'flex',
        'w-full',
        'text-left',
        'items-center',
        'justify-between',
        'py-3',
        'px-4',
        'bg-gray-50',
        'cursor-pointer',
        ...(this.isCollapsed ? [] : ['border-b', 'border-gray-200']),
      ],
      []
    );

    this.titleContainer = document.createElement('div');
    this.titleContainer.className = 'flex items-center text-black font-medium';

    this.iconSpan = document.createElement('span');
    this.iconSpan.className = 'text-gray-700 mr-2 flex-shrink-0'; // Added flex-shrink-0 to prevent icon shrinking

    if (IconHelper.hasIcon(icon)) {
      this.iconSpan.replaceChildren(IconHelper.createSvgIcon(icon));
    } else {
      errorLog('ui', `Icon "${icon}" not found, using default icon`);
      this.iconSpan.replaceChildren(IconHelper.createSvgIcon('repo'));
    }

    this.titleText = document.createElement('span');
    this.titleText.textContent = title;

    this.titleContainer.appendChild(this.iconSpan);
    this.titleContainer.appendChild(this.titleText);

    this.chevron = document.createElement('span');
    this.chevron.className = 'transform transition-transform duration-200 flex-shrink-0';
    this.chevron.replaceChildren(
      IconHelper.createSvgIcon(this.isCollapsed ? 'caretDown' : 'chevronDown')
    );

    this.header.appendChild(this.titleContainer);
    this.header.appendChild(this.chevron);

    this.body = document.createElement('div');
    this.body.className = combineClasses(
      ['py-3', 'px-4', 'bg-white', ...(this.isCollapsed ? ['hidden'] : [])],
      []
    );

    this.body.appendChild(content);
    this.body.id = `rtr-card-${nextCardId++}`;
    this.header.setAttribute('aria-controls', this.body.id);
    this.header.setAttribute('aria-expanded', String(!this.isCollapsed));

    this.header.addEventListener('click', () => this.toggle());

    this.element.appendChild(this.header);
    this.element.appendChild(this.body);
  }

  /**
   * Get the card's DOM element
   * @returns Card element
   */
  public getElement(): HTMLElement {
    return this.element;
  }

  /**
   * Get whether the card is currently collapsed
   * @returns True if collapsed
   */
  public isCardCollapsed(): boolean {
    return this.isCollapsed;
  }

  /**
   * Set the card's collapsed state
   * @param collapsed Whether the card should be collapsed
   */
  public setCollapsed(collapsed: boolean): void {
    if (this.isCollapsed !== collapsed) {
      this.toggle();
    }
  }

  /**
   * Toggle the card's collapsed state
   */
  public toggle(): void {
    this.isCollapsed = !this.isCollapsed;

    if (this.isCollapsed) {
      this.body.classList.add('hidden');
      this.body.classList.remove('block');
      this.header.classList.remove('border-b', 'border-gray-200');
    } else {
      this.body.classList.remove('hidden');
      this.body.classList.add('block');
      this.header.classList.add('border-b', 'border-gray-200');
    }

    this.chevron.replaceChildren(
      IconHelper.createSvgIcon(this.isCollapsed ? 'caretDown' : 'chevronDown')
    );
    this.header.setAttribute('aria-expanded', String(!this.isCollapsed));
  }
}
