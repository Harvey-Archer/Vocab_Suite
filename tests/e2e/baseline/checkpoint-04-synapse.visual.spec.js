import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import { VERSION } from '../../../src/config/version.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Shared config
const BASE_VIEWPORT = { width: 1280, height: 720 };
const TARGET_MODE = process.env.VOCAB_TEST_TARGET === 'dist' ? 'dist' : 'source';
const SNAPSHOT_FAMILY = TARGET_MODE;

const TARGET_URL =
  TARGET_MODE === 'dist'
    ? `file:///${path.resolve(__dirname, `../../../dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`).replace(/\\/g, '/')}`
    : `file:///${path.resolve(__dirname, '../../../src/index.html').replace(/\\/g, '/')}`;

const FIXTURES_DIR = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'baseline',
  'fixtures'
);

test.use({
  viewport: BASE_VIEWPORT,
  colorScheme: 'light',
  contextOptions: {
    reducedMotion: 'reduce', // Enforce deterministic animations
  },
  launchOptions: {
    args: ['--allow-file-access-from-files', '--disable-web-security']
  }
});

test.describe('Checkpoint 4 - Synapse Visual Characterization', () => {
  test.beforeEach(async ({ page }) => {
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
    // Navigate to target
    await page.goto(TARGET_URL);
    
    // Make layout deterministic
    await page.evaluate(() => {
      Math.random = () => 0.5;
    });
    
    await page.waitForTimeout(1500); // Wait for JS init
    await page.evaluate(() => document.fonts.ready);
  });

  async function loadLessonAndStartSynapse(page) {
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(1000);
    const synapseBtn = page.locator('#startMatching');
    await expect(synapseBtn).not.toBeDisabled({ timeout: 3000 });
    await synapseBtn.click();
    await page.waitForTimeout(1500);
  }

  test('VISUAL-STATE-01-SYNAPSE-BASELINE', async ({ page }) => {
    await loadLessonAndStartSynapse(page);

    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();
    await page.waitForTimeout(1000); // Allow nodes to settle from initial animation

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-synapse.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });

  test('VISUAL-STATE-02-SYNAPSE-CONNECTED-PATH', async ({ page }) => {
    await loadLessonAndStartSynapse(page);

    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();

    // Deterministically click a matching pair using Playwright locators
    const pairId = await page.evaluate(() => {
      const pic = document.querySelector('.syn-node.syn-picture');
      return pic ? pic.dataset.pairId : null;
    });

    console.log('Selected pairId:', pairId);

    // 5. Record the permanent-path count before interaction
    const pathCountBefore = await page.locator('.syn-complete-path').count();

    if (pairId) {
      const picLocator = page.locator(`.syn-node.syn-picture[data-pair-id="${pairId}"]`);
      const wordLocator = page.locator(`.syn-node.syn-word[data-pair-id="${pairId}"]`);
      
      console.log('Pic count:', await picLocator.count());
      console.log('Word count:', await wordLocator.count());

      // 6. Trigger the real user interaction through Playwright locator actions
      await wordLocator.click();
      await page.waitForTimeout(500);
      await picLocator.click();

      // Wait for stable rendering of permanent path
      await page.waitForSelector('.syn-complete-path', { state: 'attached' });
      await page.waitForTimeout(1000); 

      // 7. Require the permanent-path count to increase
      const pathCountAfter = await page.locator('.syn-complete-path').count();
      expect(pathCountAfter).toBeGreaterThan(pathCountBefore);

      // 8. Require the matched nodes to enter the application's authentic completed state
      await expect(picLocator).toHaveClass(/resolved/);
      await expect(wordLocator).toHaveClass(/resolved/);
    }

    // Wait for application-managed transient paths to hide naturally
    await expect(page.locator('#matchingDragPath')).toBeHidden();
    await expect(page.locator('#matchingHintPath')).toBeHidden();

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-synapse-connected-path.png`, {
      maxDiffPixels: 50,
      animations: 'disabled',
    });
  });
});
