# Changelog

All notable changes to the RateThisRepo extension will be documented in this file.

## [Unreleased]

## [0.4.0] - 2026-11-28

### Added
- Exact metrics with or without a token. Without a token, issue and pull request totals come
  from the GitHub Search API and recent commits from the Link header; with a token, from the
  GraphQL API (3 requests instead of 8). Figures fall back to estimates on the latest 100 items
  only when the search limit (10 per minute without a token) is reached, and the panel says so
- Customisable scoring weights: presets (Balanced, Production dependency, Learning resource,
  Trend watch) or per-category importance from 0 to 5. Scores are recomputed instantly, without
  new API requests; the panel shows the weights in use and each category's share of the total
- Dark mode for the panel, button, popup and options page. "Auto" follows GitHub's theme on
  repository pages and the system setting elsewhere; Light or Dark can be forced in the options
- Optional GitHub personal access token in the options: raises the API limits; stored only on
  this device, validated, shown masked and read only by the background script
- Per-repository analysis cache (6 hours, up to 30 repositories) with a "Clear cache" option;
  "Analyze Repository" in the popup always fetches fresh data
- "Analyzed X ago" in the panel and in the popup
- Archived repositories and forks are flagged in the analysis
- After the extension is updated, open GitHub pages show a "reload this page" notice instead of
  failing silently
- GitHub Actions CI: lint, typecheck, tests with coverage, Chrome and Firefox builds

### Changed
- Unknown is not bad: a category without data is shown as "Not measurable" and left out of the
  total (also with custom weights) instead of scoring zero
- Inactivity adjustment: community and maintenance describe a project's whole history, so a
  repository abandoned for years kept a high score. The total is now scaled down progressively
  after one year without pushes (down to half after two years) and halved for archived
  repositories, and the panel says why. Calibrated on 16 real repositories: abandoned and archived
  projects now score ~34-38 instead of 68-75, while active, slowly maintained and stable
  "finished" libraries are unchanged
- Activity is measured from the latest commit on the default branch instead of the last push to
  any branch: pushes by bots or to other branches made long-abandoned projects look recent
  (request/request: pushed 836 days ago, last commit 2481 days ago)
- Projects that take contributions outside GitHub (issues disabled, pull requests closed
  without merging, as in gcc-mirror/gcc and git/git) no longer get a near-zero maintenance
  score: their merge rate is not measured, and the insights explain why
- Maintenance rates measured on only a few issues or pull requests are moved towards a typical
  value (75%, weighted as 5 items): one closed issue out of one no longer gives full marks, nor
  one open issue out of one zero. Calibrated on 23 real repositories: the total changes by at
  most ~5 points for very small samples, and not at all for large projects
- Popularity scales up to ~100k stars (previously saturated at ~1.2k); contributor score scales
  up to ~100 contributors (previously saturated at 7)
- Maintenance is based on issue closure rate, pull request merge rate and licensing; recent
  commits only count towards Activity
- Very large repositories are analyzed even when GitHub refuses some lists (contributors, pull
  requests, commits); missing data is reported in the insights
- Analyses run in the background script; concurrent requests for the same repository share one run
- Panel visibility is per tab, and the popup shows the analysis of the repository open in the
  current tab
- The panel follows GitHub's in-page navigation
- README presence and size come from the GitHub API instead of page scraping
- GitHub system pages (settings, orgs, marketplace, ...) are no longer treated as repositories
- Development: WXT 0.21, Vitest 5, TypeScript 6, ESLint 10; Node.js 22.12+ is required
- Fewer permissions: the extension no longer requests `activeTab`, and its stylesheet is exposed
  to github.com only

### Fixed
- Activity used `updated_at`, which changes on stars and metadata edits; it now uses `pushed_at`
- Issue resolution rate included pull requests and mixed sampled counts with repository totals;
  open issue counts included open pull requests
- Release frequency was computed as repository age divided by release count
- Renamed or transferred repositories (e.g. facebook/react → react/react) are counted correctly
- Empty repositories no longer fail the analysis
- An analysis of one repository could be shown while viewing a different one
- An invalid or missing score was displayed as 50/100; it now reads "not enough data"
- The scoring methodology listed shares that did not add up to 100% and described popularity
  as using forks
- Insights compared category scores (out of 20) with percentage thresholds
- Average issues per month could be `Infinity` for repositories created today
- Not-found errors name the repository and suggest a token for private repositories
- The panel could not be closed, and the button and panel scrolled away with the page, after the
  upgrade to WXT 0.21; positioning and visibility no longer depend on host inline styles
- The button and panel disappeared when GitHub replaced the page body during navigation
- Opening the panel could show an old stored analysis instead of a fresh one
- Results computed from estimates were cached for 6 hours; the cache is also cleared when the
  token changes
- Unknown recent-commit counts were reported as "no recent activity"
- Empty repositories analyzed with a token reported a last update in 1970
- Stars were counted as watchers for repositories without subscribers
- Analyze in the popup failed silently when the page could not be reached
- The options page overflowed in Chrome's narrow embedded options dialog
- Health-indicator explanations ran on one line past their box and were unreadable; they now
  wrap, and also open from the keyboard
- When GitHub did not return the contributors list, the community was scored as a single
  contributor; it is now shown as not measurable and left out of the total
- Indicators contradicted the scores: the documentation line ignored the wiki, maintenance
  ignored the pull request merge rate, and fewer than 100 stars was marked as a weakness (in the
  panel and the popup)
- Insights addressed the repository owner ("your project", "consider recruiting...") instead
  of someone evaluating it; "regular release schedule" no longer fires for many but far-apart
  releases, and a missing GitHub release is informational
- Counts use thousands separators; long repository names wrap in the panel and the popup
- Text contrast in the light theme (green buttons, amber notes) and visible keyboard focus in the
  panel, popup and options page; the options toggle has an accessible name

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
