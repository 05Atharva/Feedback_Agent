import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'json'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      // Process entry points (listen / CLI wiring) are exercised manually, not in unit tests.
      exclude: ['src/index.ts', 'src/seed.ts'],
    },
  },
});
