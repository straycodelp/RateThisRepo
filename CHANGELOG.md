# Changelog

All notable changes to RateThisRepo.

## [Unreleased]

### Added
- Each category in the panel lists the parts of its score (for example "Stars (84,428): 20/20"
  or "Pull requests merged (75% of 9,329): 6/8") and says when parts without data were left out.
- Accessibility: the panel's cards open and close from the keyboard and announce their state,
  Escape closes the panel (unless a field or dialog of the page has the focus), score bars are
  exposed as meters, and screen readers read each health indicator's verdict.

### Changed
- Scores are shown as whole numbers (73/100, 16/20).
- Documentation measures the README in words of prose (badges, code and links left out) rather
  than bytes; a documentation site counts as much as a detailed README, the wiki no longer counts
  (it is enabled by default), a homepage on github.com is not a documentation site, and the
  contributing guide, code of conduct and issue or pull request templates add points.
- Forks are compared with the original repository. A copy without commits of its own is not
  rated (only its own stars are shown) and the panel links to the original; forks with commits
  of their own show how far they have diverged and are scored on their own data: the
  contributors to their own commits, their own files for contributors, and a documentation
  site only if it is not the original's.
- A README that opens by declaring the project deprecated or unmaintained is reported first.
- The license is no longer listed as a strength when maintenance, which scores it, cannot be
  measured; a missing documentation site no longer claims the documentation is limited to the
  README.
- Projects that review code outside GitHub (pull requests closed without merging, at least 50)
  have no merge rate even when they use GitHub issues, as golang/go.
- Bots are left out of the contributor count and the bus factor.
- Insights and the maintenance indicator use the same small-sample adjustment as the score.

### Fixed
- Any 403 answer to the contributors request was read as "too many contributors to list" and
  scored as a very large community; secondary rate limits are now reported as rate limiting.
- A failed README or releases request was reported as "No README" or "No GitHub releases" and
  lowered the score; it is now unknown. Results with missing data are cached for 10 minutes.

## [0.4.3] - 2026-12-05

### Changed
- The panel is built with DOM nodes instead of HTML strings, as required by the Firefox Add-ons
  review. No visible change.

## [0.4.2] - 2026-12-05

### Added
- Firefox support (Firefox 140 and later, desktop). The optional GitHub token is used only
  after the user allows Firefox to send authentication information; without that consent the
  extension works without a token.

### Fixed
- Builds included CSS classes found in local files outside the source folder, so they differed
  between machines.

## [0.4.1] - 2026-11-29

### Changed
- New logo and icons: a yellow tape measure with RTR (Rate This Repo). It also appears in the
  panel, popup and options headers.
- The floating button shows the logo mark; with the panel open it is inverted instead of red.
- New short description: "Because in repositories, it's not just size that matters."

### Fixed
- "Points to consider" showed HTML tags around the weakest category name.
- The panel covered the top of the floating button.

## [0.4.0] - 2026-11-29

### Added
- Exact issue, pull request and commit counts without a token (GitHub Search API and Link
  headers) and with a token (GraphQL API). When the search limit is reached, figures are
  estimated from the latest 100 items and the panel says so.
- Custom category weights: presets (Balanced, Production dependency, Learning resource,
  Trend watch) or per-category importance from 0 to 5, applied without new API requests.
- Dark mode for the panel, button, popup and options page: Auto (follows GitHub or the
  system), Light or Dark.
- Optional GitHub personal access token, stored only on the device and used only by the
  background script.
- Per-repository analysis cache (6 hours, up to 30 repositories) and a "Clear cache" option.
  "Analyze Repository" in the popup always fetches fresh data.
- "Analyzed X ago" in the panel and the popup.
- Archived repositories and forks are flagged.
- A "reload this page" notice on open GitHub pages after the extension is updated.
- GitHub Actions CI: lint, type check, tests with coverage, Chrome and Firefox builds.

### Changed
- Categories without data are shown as "Not measurable" and left out of the total.
- The total is reduced after one year without commits, down to half at two years, and halved
  for archived repositories. The panel shows the reason.
- Activity is measured from the latest commit on the default branch.
- Projects that take contributions outside GitHub (issues disabled, pull requests closed
  without merging) have no merge rate.
- Maintenance rates measured on few issues or pull requests are adjusted towards a typical
  value.
- Popularity scales up to about 100k stars, the contributor score up to about 100
  contributors.
- Maintenance uses issue closure rate, pull request merge rate and license. Recent commits
  count only towards Activity.
- Very large repositories are analyzed even when GitHub refuses some lists. Missing data is
  listed in the insights.
- Analyses run in the background script. Concurrent requests for a repository share one run.
- Panel visibility is per tab. The popup shows the analysis of the repository in the current
  tab.
- The panel follows GitHub's in-page navigation.
- README presence and size come from the GitHub API.
- GitHub system pages (settings, organizations, marketplace, ...) are not treated as
  repositories.
- Insights describe the repository instead of addressing its owner.
- The extension no longer requests `activeTab`. Its stylesheet is exposed to github.com only.
- Development: WXT 0.21, Vitest 5, TypeScript 6, ESLint 10. Node.js 22.12+ is required.

### Fixed
- Activity used `updated_at`, which also changes on stars and metadata edits.
- The issue resolution rate counted pull requests and mixed sample counts with totals.
- Release frequency was computed as repository age divided by release count.
- Renamed or transferred repositories were counted incorrectly.
- Empty repositories failed the analysis.
- The analysis of another repository could be shown after navigating.
- Invalid or missing scores were shown as 50/100.
- The methodology card listed shares that did not add up to 100%.
- Insights compared category scores (out of 20) with percentage thresholds.
- Average issues per month could be `Infinity` for repositories created on the same day.
- Not-found errors did not name the repository.
- After the upgrade to WXT 0.21, the panel could not be closed and the button and panel
  scrolled with the page.
- The button and panel disappeared when GitHub replaced the page body.
- Opening the panel could show an outdated stored analysis.
- Estimated results were cached. The cache is now also cleared when the token changes.
- Unknown recent-commit counts were reported as no recent activity.
- Empty repositories analyzed with a token reported a last update in 1970.
- Stars were counted as watchers for repositories without subscribers.
- "Analyze" in the popup failed silently when the page could not be reached.
- The options page overflowed Chrome's embedded options dialog.
- Health indicator explanations did not wrap and could not be opened from the keyboard.
- When GitHub did not return the contributors list, the community was scored as a single
  contributor.
- Health indicators contradicted the category scores (wiki, merge rate, fewer than 100 stars).
- "Regular releases" was reported for infrequent releases.
- Counts had no thousands separators. Long repository names overflowed.
- Insufficient text contrast in the light theme and no visible keyboard focus.

## [0.3.1] - 2025-05-12

### Added
- Type-safe messaging architecture for reliable cross-context communication
- Enhanced state management with batched updates for better performance
- Comprehensive testing utilities for consistent unit testing
- Improved error handling and recovery throughout the extension

### Changed
- Refactored background script to use message handlers
- Enhanced content script message handling for better maintainability
- Standardized testing approach for Shadow DOM components
- Improved event management in StateManager

### Fixed
- Potential race conditions in state updates
- Improved error handling for edge cases
- Enhanced reliability of panel visibility state

## [0.3.0] - 2025-04-18

### Added
- WXT framework migration for cross-browser compatibility
- Shadow DOM encapsulation for proper UI isolation
- Tailwind CSS integration for styling components
- Modular architecture with clear separation of concerns
- Type-safe messaging architecture
- Service worker lifecycle management
- State management with event system
- Enhanced error handling with Shadow DOM error display

### Changed
- Refactored content script into smaller, focused modules
- Converted background/content scripts to use WXT patterns
- Improved UI components with Shadow DOM encapsulation
- Enhanced testing infrastructure with Vitest
- Replaced Chrome API calls with browser API pattern
- Improved error boundaries for component initialization

### Fixed
- Global overlay replaced with Shadow DOM internal overlay 
- JS-based tooltips converted to CSS-only approach
- Resource cleanup when components are removed
- Proper error handling for invalid data

## [0.2.0] - 2025-03-29

### Added
- Options page with toggle for floating button visibility
- Debug utilities and separate build modes for development/production
- Improved state synchronization between popup and content script
- Version management scripts for easier versioning
- Environment-based configuration system
- Better storage handling for state persistence

### Fixed
- Fixed synchronization issues between popup and floating button
- Fixed panel state persistence between page reloads

## [0.1.0] - 2025-03-28

### Added
- Initial release with GitHub repository analysis
- Refactored UI components for better maintainability
- Standardized UI component rendering approach
- Implemented component-based architecture
- Added collapsible metric panels
- Detailed repository health indicators
- Comprehensive scoring system for repository quality
