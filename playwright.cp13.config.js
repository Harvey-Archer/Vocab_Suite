import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e/classroom',
  timeout: 60000,
  retries: 0,
  workers: 1,
  use: {
    headless: true,
  },
});
