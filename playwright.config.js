import { defineConfig } from '@playwright/test';

if (process.argv.some((arg) => arg.includes('accessibility')) && !process.env.VOCAB_TEST_TARGET) {
  process.env.VOCAB_TEST_TARGET = 'dist';
}

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 0,
  use: {
    headless: true,
  },
  projects: [
    {
      name: 'baseline',
      testDir: './tests/e2e/baseline',
      use: {
        browserName: 'chromium',
      },
    },
    {
      name: 'harness',
      testDir: './tests/e2e',
      testMatch: 'harness.spec.js',
      use: {
        browserName: 'chromium',
      },
    },
    {
      name: 'accessibility',
      testDir: './tests/e2e/accessibility',
      use: {
        browserName: 'chromium',
      },
    },
  ],
});
