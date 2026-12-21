import { test, expect } from '@playwright/test';
import path from 'path';
import { VERSION } from '../../../src/config/version.js';

// Shared config
const BASE_VIEWPORT = { width: 1280, height: 720 };
const TARGET_MODE = process.env.VOCAB_TEST_TARGET === 'dist' ? 'dist' : 'source';
const SNAPSHOT_FAMILY = TARGET_MODE;

const TARGET_URL =
  TARGET_MODE === 'dist'
    ? `file:///${path.resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`).replace(/\\/g, '/')}`
    : `file:///${path.resolve('src/index.html').replace(/\\/g, '/')}`;

test.describe('Checkpoint 4 - Shared Core Visual Characterization', () => {
  test.use({
    viewport: BASE_VIEWPORT,
    colorScheme: 'light',
    contextOptions: {
      reducedMotion: 'reduce', // Enforce deterministic animations
    },
  });

  test.beforeEach(async ({ page, browser }) => {
    // Navigate to target
    await page.goto(TARGET_URL);
    await page.waitForTimeout(1500); // Wait for JS init

    // Log observability
    console.log(`Resolved target mode: ${TARGET_MODE}`);
    console.log(`Expected target: ${TARGET_URL}`);
    console.log(`Initial requested URL: ${TARGET_URL}`);
    console.log(`Final page url: ${page.url()}`);
    // eslint-disable-next-line no-undef
    console.log(`Pathname: ${new URL(page.url()).pathname}`);
    console.log(`Snapshot family: ${SNAPSHOT_FAMILY}`);
    console.log(`Viewport: ${BASE_VIEWPORT.width}x${BASE_VIEWPORT.height}`);
    console.log(`Browser version: ${browser.version()}`);

    // Ensure fonts are loaded
    await page.evaluate(() => document.fonts.ready);
  });

  test('VISUAL-STATE-01-APP-STARTUP', async ({ page }) => {
    // Assert initial memory setup view matches
    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-memory-setup.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });

  test('VISUAL-STATE-02-APP-SWITCHER', async ({ page }) => {
    // App switcher is visible by default
    const switcher = page.locator('#appSwitcher');
    await expect(switcher).toHaveScreenshot(`${SNAPSHOT_FAMILY}-app-switcher.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });

  test('VISUAL-STATE-03-DIALOG-ABOUT', async ({ page }) => {
    await page.evaluate(() => document.getElementById('aboutModal').classList.remove('hidden'));
    const aboutModal = page.locator('#aboutModal');
    await expect(aboutModal).not.toHaveClass(/hidden/);
    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-dialog-about.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });

  test('VISUAL-STATE-09-SHARED-TOAST', async ({ page }) => {
    // Trigger global toast deterministically
    await page.evaluate(() => {
      const toast = document.getElementById('mainToast');
      toast.textContent = 'Lesson saved successfully! Check your downloads.';
      toast.className = 'main-toast show success';
    });
    // Wait for the show class to be rendered
    await page.waitForSelector('#mainToast.show', { state: 'visible' });

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-shared-toast.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });

  test('VISUAL-STATE-10-SHARED-CORE-NARROW', async ({ page }) => {
    // Resize viewport to mobile (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    // Assert initial layout matches narrow view
    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-shared-core-narrow.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });
});
