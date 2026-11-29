# RateThisRepo

![Because in repositories, it's not just size that matters](branding/social-preview.png)

Browser extension that scores the quality of GitHub repositories.

## Features

- Score out of 100 across five categories: popularity, activity, community, maintenance and
  documentation. Categories without data are left out of the total.
- Health indicators, strengths, points to consider and detailed metrics in a panel on the
  repository page.
- Custom category weights, with presets.
- Light and dark themes; Auto follows GitHub.
- Optional GitHub token for higher API limits; per-repository analysis cache.
- Chrome, Edge and Firefox.

The scoring methodology is shown in the panel. Changes are listed in the
[CHANGELOG](CHANGELOG.md).

## Requirements

- Node.js 22.12+
- pnpm 10+

## Commands

```bash
pnpm install
pnpm dev                 # development build with hot reload (Chrome)
pnpm dev:firefox
pnpm build               # production build: .output/chrome-mv3
pnpm build:firefox       # .output/firefox-mv2
pnpm zip                 # distribution archive
pnpm zip:firefox
pnpm check-types
pnpm lint
pnpm test
pnpm test:coverage
```

## Loading the extension

**Chrome / Edge**: `pnpm build`, open `chrome://extensions` (or `edge://extensions`), enable
Developer mode, choose "Load unpacked" and select `.output/chrome-mv3`.

**Firefox**: `pnpm build:firefox`, open `about:debugging#/runtime/this-firefox`, choose
"Load Temporary Add-on" and select any file in `.output/firefox-mv2`.

## Project structure

```
src/
├── analysis/      insight rules (strengths, points to consider)
├── assets/        Tailwind stylesheet for the injected UI
├── entrypoints/   background, content script, popup, options page
├── interfaces/    shared types
├── services/      messaging, storage, state, analysis runner
├── ui/            panel and button components (Shadow DOM)
└── utils/         GitHub API, snapshots, scoring, cache
tests/unit/        Vitest unit tests
```

Built with [WXT](https://wxt.dev). The injected UI renders in Shadow DOM with Tailwind CSS,
so it does not affect GitHub's styles. Analyses run in the background script, which is the
only context that reads the token.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
