import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  imports: {
    // Add directories to auto-import from
    dirs: ['src/analysis', 'src/services', 'src/ui', 'src/utils'],
    // Configure auto-imports for ESLint
    eslintrc: {
      enabled: true,
    },
  },
  manifest: {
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
    incognito: 'split',
    name: 'RateThisRepo',
    options_page: 'options.html',
    permissions: ['storage'],
    version: '0.4.0',
    web_accessible_resources: [
      {
        // Only GitHub needs it: exposing it everywhere lets any site detect the extension
        matches: ['https://github.com/*'],
        resources: ['assets/tailwind.css'],
      },
    ],
  },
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
});
