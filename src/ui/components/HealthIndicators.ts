import { type AnalysisResult } from '@/interfaces/analysis.interface';
import { element, svgFromMarkup } from '@/ui/helpers/dom';
import { IconHelper } from '@/ui/helpers/IconHelper';
import {
  activityStatus,
  communityStatus,
  documentationStatus,
  formatCount,
  type IndicatorStatus,
  maintenanceStatus,
  popularityStatus,
} from '@/ui/helpers/indicator-status';
import { combineClasses, COMPONENT_CLASSES } from '@/ui/styles/button-animations';

/** The contributors list holds at most one page */
const MAX_LISTED_CONTRIBUTORS = 100;

/** Status icons (constant markup, parsed into nodes) */
const STATUS_ICON_UNKNOWN = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18Z" stroke="#8b949e" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M7 10H13" stroke="#8b949e" stroke-width="2" stroke-linecap="round"/>
        </svg>`;

const STATUS_ICON_GOOD = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18Z" stroke="#2ea44f" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M7 10L9 12L13 8" stroke="#2ea44f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;

const STATUS_ICON_WEAK = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18Z" stroke="#d73a49" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 8L8 12" stroke="#d73a49" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M8 8L12 12" stroke="#d73a49" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;

/**
 * Component for displaying health indicators
 */
export class HealthIndicators {
  private static readonly TOOLTIPS = {
    activity:
      'Measure of recent updates and development pace based on commits and last update time.',
    busFactor:
      "The 'bus factor' measures project risk if key contributors leave. A higher number is better, meaning knowledge is well distributed among team members. A lower number indicates high dependency on few contributors.",
    documentation:
      'A README and its length in words of prose, a documentation site, the description, and files for contributors.',
    forks:
      'Copies of the repository made by other users. Suggests reuse and adaptation of the code.',
    maintenance:
      'Share of all issues that were closed and share of closed pull requests that were merged (including those of the maintainers).',
    stars:
      "GitHub's way for users to bookmark or show appreciation for a repository. Indicates popularity.",
  };
  private container: HTMLElement;

  private indicatorsContainer: HTMLElement;

  /**
   * Create a new health indicators component
   */
  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'mt-8';

    const header = document.createElement('h3');
    header.className = 'flex items-center text-lg font-semibold mb-4 text-gray-900';

    const headerContent = document.createElement('span');
    headerContent.className = 'ml-2';
    headerContent.textContent = 'Health Indicators';

    header.append(IconHelper.createSvgIcon('calendar'), headerContent);

    this.container.appendChild(header);

    this.indicatorsContainer = document.createElement('div');
    this.indicatorsContainer.className = 'space-y-3';
    this.container.appendChild(this.indicatorsContainer);
  }

  /**
   * Get the component's root element
   * @returns The component's DOM element
   */
  public getElement(): HTMLElement {
    return this.container;
  }

  /**
   * Set the data to display
   * @param data Analysis result data
   */
  public setData(data: AnalysisResult): void {
    this.indicatorsContainer.replaceChildren();

    // A category without data is unknown (null), not a failure
    const maintenance = maintenanceStatus(data);

    const indicators: Array<{
      name: string;
      status: IndicatorStatus;
      tooltip: string;
      value: string;
    }> = [
      {
        name: 'Popularity',
        status: popularityStatus(data),
        tooltip: HealthIndicators.TOOLTIPS.stars + ' ' + HealthIndicators.TOOLTIPS.forks,
        value: this.getPopularityMessage(data),
      },
      {
        name: 'Activity',
        status: activityStatus(data),
        tooltip: HealthIndicators.TOOLTIPS.activity,
        value: data.activityMessage || this.getActivityMessage(data),
      },
      {
        name: 'Community',
        status: communityStatus(data),
        tooltip: HealthIndicators.TOOLTIPS.busFactor,
        value:
          communityStatus(data) === null
            ? (unmeasurableReason(data, 'Community') ??
              'Not measurable: GitHub did not return the contributors list')
            : this.getCommunityMessage(data),
      },
      {
        name: 'Maintenance',
        status: maintenance,
        tooltip: HealthIndicators.TOOLTIPS.maintenance,
        value:
          maintenance === null
            ? 'Not measurable from GitHub issues and pull requests'
            : this.getMaintenanceMessage(data),
      },
      {
        name: 'Documentation',
        status: documentationStatus(data),
        tooltip: HealthIndicators.TOOLTIPS.documentation,
        value: this.getDocumentationMessage(data),
      },
    ];

    // A copy of another repository: only its own popularity is rated
    const inherited =
      data.notRated && data.fork ? `Not rated: inherited from ${data.fork.parent}` : null;
    const shown = inherited
      ? indicators.map(i =>
          i.name === 'Popularity' ? i : { ...i, status: null, value: inherited }
        )
      : indicators;

    shown.forEach(indicator => {
      const indicatorElement = document.createElement('div');

      indicatorElement.className = combineClasses(
        [
          'flex',
          'items-center',
          'p-3',
          'rounded-md',
          'mb-3',
          'border-l-4',
          'border-solid',
          'text-gray-900',
          indicator.status === null
            ? 'bg-gray-100 border-gray-400'
            : indicator.status
              ? 'bg-[#34d39933] border-green-400'
              : 'bg-[#ef44441a] border-red-500',
        ],
        []
      );

      const iconSpan = document.createElement('span');
      iconSpan.className = 'flex-shrink-0 text-current';

      if (indicator.status === null) {
        // Neutral icon: unknown, neither good nor bad
        iconSpan.replaceChildren(svgFromMarkup(STATUS_ICON_UNKNOWN));
      } else if (indicator.status) {
        // Success icon
        iconSpan.replaceChildren(svgFromMarkup(STATUS_ICON_GOOD));
      } else {
        // Error icon
        iconSpan.replaceChildren(svgFromMarkup(STATUS_ICON_WEAK));
      }

      iconSpan.firstElementChild?.setAttribute('aria-hidden', 'true');
      indicatorElement.appendChild(iconSpan);
      // The icon and color carry the verdict visually; screen readers get it in words
      indicatorElement.appendChild(element('span', 'sr-only', verdictText(indicator.status)));

      const valueContainer = document.createElement('div');
      valueContainer.className = 'ml-4 flex-1';

      let nameElement;

      if (indicator.tooltip) {
        const tooltipContainer = document.createElement('div');
        tooltipContainer.className = 'relative inline-block group';

        // Focusable, so the explanation is also available from the keyboard
        const tooltipId = `rtr-tooltip-${indicator.name.toLowerCase()}`;
        const nameSpan = document.createElement('span');
        nameSpan.className = 'font-semibold text-gray-900 cursor-help rounded-sm';
        nameSpan.tabIndex = 0;
        nameSpan.setAttribute('aria-describedby', tooltipId);
        nameSpan.textContent = `${indicator.name}:`;

        tooltipContainer.appendChild(nameSpan);

        // Long explanation: wraps within a fixed width (rtr-tooltip-wrap)
        const tooltipText = document.createElement('div');
        tooltipText.id = tooltipId;
        tooltipText.setAttribute('role', 'tooltip');
        tooltipText.className = combineClasses(
          ['bottom-full', 'left-0', 'mb-1', 'text-sm'],
          [COMPONENT_CLASSES.TOOLTIP, 'rtr-tooltip-wrap']
        );
        tooltipText.textContent = indicator.tooltip;

        const tooltipArrow = document.createElement('div');
        tooltipArrow.className = 'rtr-tooltip-arrow';
        tooltipText.appendChild(tooltipArrow);

        tooltipContainer.appendChild(tooltipText);
        nameElement = tooltipContainer;
      } else {
        nameElement = document.createElement('span');
        nameElement.className = 'font-semibold text-gray-900';
        nameElement.textContent = `${indicator.name}:`;
      }

      const valueText = document.createElement('span');
      valueText.className = 'ml-1 text-gray-700';
      valueText.textContent = indicator.value;

      valueContainer.appendChild(nameElement);
      valueContainer.appendChild(valueText);
      indicatorElement.appendChild(valueContainer);

      this.indicatorsContainer.appendChild(indicatorElement);
    });
  }

  /**
   * Generate activity message with fallbacks
   * @param data Analysis result data
   * @returns Formatted activity message
   */
  private getActivityMessage(data: AnalysisResult): string {
    const days = data.metrics.daysSinceLastUpdate || 0;
    const commits = data.metrics.recentCommits || 0;

    let message = `Last updated ${days} ${days === 1 ? 'day' : 'days'} ago`;

    if (commits > 0) {
      message += `, ${commits} recent ${commits === 1 ? 'commit' : 'commits'}`;
    } else {
      message += days < 30 ? ', but no recent commits' : ', no recent activity';
    }

    return message;
  }

  /**
   * Generate community message with fallbacks
   * @param data Analysis result data
   * @returns Formatted community message
   */
  private getCommunityMessage(data: AnalysisResult): string {
    const contributors = data.metrics.contributors || 1;
    const busFactor = data.metrics.busFactor || 1;
    // The contributors list is limited to one page of 100
    const count = contributors >= MAX_LISTED_CONTRIBUTORS ? '100+' : formatCount(contributors);

    const who = contributors === 1 ? 'contributor' : 'contributors';
    // A rated fork is measured on its own commits (see withForkOwnData)
    const own = data.fork && !data.notRated ? " to the fork's own commits" : '';
    return `${count} ${who}${own}, bus factor of ${busFactor}`;
  }

  /**
   * Generate documentation message with fallbacks
   * @param data Analysis result data
   * @returns Formatted documentation message
   */
  private getDocumentationMessage(data: AnalysisResult): string {
    const readme = !data.hasReadme
      ? 'No README'
      : data.readmeWords === undefined
        ? 'Has README'
        : `README of ${formatCount(data.readmeWords)} words`;
    const parts = [
      readme,
      data.hasWebsite ? 'documentation site' : 'no documentation site',
      data.contributorFiles?.contributing ? 'contributing guide' : null,
    ].filter(Boolean);
    return parts.join(', ');
  }

  /**
   * Generate maintenance message with fallbacks
   * @param data Analysis result data
   * @returns Formatted maintenance message
   */
  private getMaintenanceMessage(data: AnalysisResult): string {
    const known = (rate: string | undefined): rate is string =>
      rate !== undefined && Number.isFinite(parseFloat(rate));
    const { closedIssues = 0, issueResolutionRate, openIssues = 0, prMergeRate } = data.metrics;
    const total = formatCount(closedIssues + openIssues);

    const parts = [
      known(issueResolutionRate)
        ? `${issueResolutionRate} of issues closed (${formatCount(closedIssues)}/${total})`
        : 'issues not measured',
      known(prMergeRate) ? `${prMergeRate} of pull requests merged` : null,
    ].filter(Boolean);

    return parts.join(', ');
  }

  /**
   * Generate popularity message with fallbacks
   * @param data Analysis result data
   * @returns Formatted popularity message
   */
  private getPopularityMessage(data: AnalysisResult): string {
    const stars = data.metrics.stars || 0;
    const forks = data.metrics.forks || 0;
    const starLabel = stars === 1 ? 'star' : 'stars';
    const forkLabel = forks === 1 ? 'fork' : 'forks';
    return `${formatCount(stars)} ${starLabel}, ${formatCount(forks)} ${forkLabel}`;
  }
}

/** Why a category could not be measured, as its description states it */
function unmeasurableReason(data: AnalysisResult, name: string): null | string {
  const description = data.categories.find(c => c.name === name)?.description ?? '';
  return description.startsWith('Not measurable') ? description : null;
}

/** The verdict of an indicator in words */
function verdictText(status: IndicatorStatus): string {
  if (status === null) return 'Not measured';
  return status ? 'Good' : 'Needs attention';
}
