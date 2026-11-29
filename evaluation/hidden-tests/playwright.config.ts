import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.APP_URL ?? 'http://localhost:4000';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 6_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.RESULTS_FILE ?? 'results/results.json' }],
  ],
  use: {
    baseURL,
    actionTimeout: 7_000,
    navigationTimeout: 15_000,
    screenshot: 'off',
    trace: 'off',
  },
  projects: [
    { name: 'api', testDir: './tests/api' },
    {
      name: 'contract',
      testDir: './tests/contract',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'e2e',
      testDir: './tests/e2e',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, acceptDownloads: true },
    },
  ],
});
