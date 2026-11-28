# Changelog

All notable changes to the RateThisRepo extension will be documented in this file.

## [Unreleased]

### Added
- Exact metrics without a token: issue and pull request totals come from the Search API and the
  recent-commit count from the Link header, so results match the token (GraphQL) path; figures
  fall back to estimates only when the search limit (10 per minute) is reached, and the panel
  says so
- With a token, data comes from the GitHub GraphQL API: exact repository-wide issue, pull request
  and recent-commit counts in 3 requests instead of 8; falls back to REST on unexpected responses
- Without a token, the panel notes that issue and pull request figures are estimates
- Very large repositories are analyzed even when GitHub refuses some lists (contributors, pull
  requests, commits); missing data is reported in the insights instead of failing the analysis
- Unknown is not bad: categories without data are shown as "Not measurable" and left out of the
  total (also with custom weights) instead of scoring zero; Maintenance uses only the available
  rates, and Activity relies on push recency when the commit list is unavailable
- Customisable scoring weights: presets (Balanced, Production dependency, Learning resource,
  Trend watch) or per-category importance from 0 to 5; scores are recomputed instantly from the
  stored category scores, without new API requests
- The panel shows the weights in use, each category's share of the total and an up-to-date
  scoring methodology
- Dark mode for the panel, button, popup and options page: "Auto" follows GitHub's theme on
  repository pages and the system setting elsewhere, or force Light/Dark in the options
- Optional GitHub personal access token in the options (raises the API limit from 60 to
  5,000 requests per hour); stored only in local storage, validated and shown masked
- Per-repository analysis cache (6 hours, up to 30 repositories) with a "Clear cache" option;
  the popup's "Analyze Repository" always fetches fresh data
- "Analyzed X ago" in the panel and in the popup
- Raw score inputs are saved with each analysis, so scores can be recomputed without new requests
- Clearer errors for invalid tokens (401) and a hint to add a token when rate limited
- Archived repositories and forks are flagged in the analysis
- Panel follows GitHub's in-page navigation (no stale analysis when switching repository)
- Unit tests for score calculation, metrics, bus factor, GitHub API client and URL parsing
- GitHub Actions CI: lint, typecheck, tests with coverage, Chrome and Firefox builds

### Changed
- Analyses run in the background script: the GitHub token is no longer loaded in the content
  script running on github.com pages; concurrent requests for the same repository share one run
- Panel visibility is per tab: closing the panel in one tab no longer closes it in the others
- The popup shows the analysis of the repository open in the current tab instead of the last
  analysis performed anywhere
- Popularity now scales up to ~100k stars (previously saturated at ~1.2k)
- Contributor score is logarithmic and scales up to ~100 contributors (previously saturated at 7)
- Maintenance score no longer counts recent commits (already part of Activity); issue resolution
  and PR merge rate now weigh 8 points each, license 4
- README presence and size come from the GitHub API instead of page scraping
- Repository page detection shared by content script and popup; GitHub system pages
  (settings, orgs, marketplace, ...) are no longer treated as repositories

### Fixed
- Searches use the repository's canonical name, so renamed or transferred repositories
  (e.g. facebook/react → react/react) are counted correctly
- An invalid or missing score was displayed as 50/100; it now reads "not enough data"
- Insights compared category scores (out of 20) with percentage thresholds
- Empty repositories no longer fail the analysis (409 on commits, 204 on contributors)
- Not-found errors suggest adding a token, since private repositories need one
- Activity used `updated_at`, which changes on stars and metadata edits; now uses `pushed_at`
- Issue resolution rate included pull requests and mixed sampled counts with repository totals
- Open issue count included open pull requests
- Release frequency was computed as repository age divided by release count
- Average issues per month could be `Infinity` for repositories created today
- An analysis of one repository could be shown while viewing a different one
- Type errors in the test suite and a previously skipped ToggleButton test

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
