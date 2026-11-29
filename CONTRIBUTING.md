# Contributing

## Branches

| Branch | Purpose |
|---|---|
| `main` | Released code. Each release is tagged `vX.Y.Z`. |
| `develop` | Integration branch. Pull requests target it. |
| `feature/*`, `bugfix/*` | Work branches, created from `develop`. |
| `release/X.Y.Z` | Release preparation, created from `develop`, merged into `main`. |

## Pull requests

1. Branch from an up-to-date `develop`.
2. Keep each commit focused and use [Conventional Commits](https://www.conventionalcommits.org/):
   `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, with an optional scope,
   e.g. `fix(scoring): ...`.
3. Before pushing, run `pnpm lint`, `pnpm check-types`, `pnpm test` and `pnpm build`. CI runs
   the same checks and the Firefox build.
4. Open the pull request against `develop`. Describe the change and how it was tested, and
   update the CHANGELOG under `[Unreleased]` for user-visible changes.

## Code

- TypeScript, strict. Explicit types on exported functions.
- Small, focused modules. Pure functions for analysis, scoring and caching.
- Unknown is not bad: data that cannot be measured is `null` or `'N/A'`, never zero.
- Repository data is inserted as text (`textContent`), never as HTML.
- The GitHub token is read only in the background script.
- JSDoc on public functions. Comments explain why, not what the next line does.
- Tests for new behaviour in `tests/unit`, mirroring `src`.

## Injected UI styles

The panel and button render in Shadow DOM (`createShadowRootUi` with `cssInjectionMode: 'ui'`)
and are styled with Tailwind utilities plus `rtr-` classes from `src/assets/tailwind.css`:

| Class | Use |
|---|---|
| `rtr-component` | Root of every shadow UI; carries the theme variables |
| `rtr-dark` | Added to the root by `ThemeService` for the dark palette |
| `rtr-success`, `rtr-warning`, `rtr-error` | Status text (`rtr-bg-*`, `rtr-bg-*-light`, `rtr-border-*` for backgrounds and borders) |
| `rtr-tooltip` | CSS-only tooltip, shown when a `.group` ancestor is hovered or focused |
| `rtr-bar` | Progress bar |

Class names are exported from `src/ui/styles/button-animations.ts`. Host positioning uses the
`data-rtr-ui` and `data-rtr-hidden` attributes, because WXT resets inline host styles.

## Releases

1. Create `release/X.Y.Z` from `develop`.
2. Set the version in `package.json` and move the `[Unreleased]` CHANGELOG entries under
   `[X.Y.Z] - YYYY-MM-DD`.
3. Open a pull request from `release/X.Y.Z` to `main` and merge it with a merge commit.
4. Tag the merge commit on `main`: `git tag -a vX.Y.Z -m "X.Y.Z"` and
   `git push origin vX.Y.Z`.
5. Publish a GitHub release for the tag with the CHANGELOG entries, and attach
   `pnpm zip` / `pnpm zip:firefox` archives.
6. Merge `main` back into `develop` (`git merge --no-ff main`) and delete the release branch.

## Questions

Open an issue.
