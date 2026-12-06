import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

/**
 * Firefox (AMO) settings. The ID is permanent. The optional GitHub token is
 * declared as authentication data: Firefox asks the user before it is used.
 */
const FIREFOX_SETTINGS = {
  browser_specific_settings: {
    gecko: {
      data_collection_permissions: {
        optional: ['authenticationInfo'],
        required: ['none'],
      },
      id: 'ratethisrepo@straycodelp',
      strict_min_version: '140.0',
    },
    // data_collection_permissions is supported on Android only from Firefox 142
    gecko_android: {
      strict_min_version: '142.0',
    },
  },
};

export default defineConfig({
  imports: {
    // Add directories to auto-import from
    dirs: ['src/analysis', 'src/services', 'src/ui', 'src/utils'],
    // Configure auto-imports for ESLint
    eslintrc: {
      enabled: true,
    },
  },
  manifest: ({ browser }) => ({
    action: {
      default_icon: {
        '16': 'icon/icon16.png',
        '32': 'icon/icon32.png',
        '48': 'icon/icon48.png',
        '128': 'icon/icon128.png',
      },
      default_popup: 'popup.html',
    },
    description:
      "Because in repositories, it's not just size that matters. A quality score for any GitHub repository.",
    homepage_url: 'https://github.com/straycodelp/RateThisRepo',
    host_permissions: ['*://github.com/*', '*://api.github.com/*'],
    icons: {
      '16': 'icon/icon16.png',
      '32': 'icon/icon32.png',
      '48': 'icon/icon48.png',
      '128': 'icon/icon128.png',
    },
    // Firefox supports neither "split" nor the key's other Chrome semantics
    ...(browser === 'firefox' ? FIREFOX_SETTINGS : { incognito: 'split' as const }),
    name: 'RateThisRepo',
    options_page: 'options.html',
    permissions: ['storage'],
    version: '0.4.3',
    web_accessible_resources: [
      {
        // Only GitHub needs it: exposing it everywhere lets any site detect the extension
        matches: ['https://github.com/*'],
        resources: ['assets/tailwind.css'],
      },
    ],
  }),
  srcDir: 'src',
  vite: () => ({
    // Add enhanced CSS support for Shadow DOM
    css: {
      postcss: {
        plugins: [],
      },
    },
    plugins: [tailwindcss()],
  }),
  zip: {
    // Sources for the Firefox review: only what is needed to rebuild the extension
    excludeSources: ['.playwright-mcp/**', 'branding/**/*.png', 'coverage/**'],
  },
});
