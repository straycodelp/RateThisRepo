import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    coverage: {
      // Measure every source file, not only those loaded by tests (Vitest 4+ default)
      include: ['src/**/*.ts'],
    },
    include: ['./tests/unit/**/*.test.ts'],
    mockReset: true,
    restoreMocks: true,
    setupFiles: ['./tests/setup.ts'],
  },
});
