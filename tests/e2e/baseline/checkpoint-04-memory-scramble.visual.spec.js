import { test, expect } from '@playwright/test';
import path from 'path';
import { VERSION } from '../../../src/config/version.js';

const BASE_VIEWPORT = { width: 1280, height: 720 };
const TARGET_MODE = process.env.VOCAB_TEST_TARGET === 'dist' ? 'dist' : 'source';
const SNAPSHOT_FAMILY = TARGET_MODE;

const TARGET_URL =
  TARGET_MODE === 'dist'
    ? `file:///${path.resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`).replace(/\\/g, '/')}`
    : `file:///${path.resolve('src/index.html').replace(/\\/g, '/')}`;

test.describe('Checkpoint 4 - Batch 2 Visual Characterization', () => {
  test.use({
    viewport: BASE_VIEWPORT,
    colorScheme: 'light',
    contextOptions: {
      reducedMotion: 'reduce',
    },
  });

  test.beforeEach(async ({ page }) => {
    await page.goto(TARGET_URL);
    await page.waitForTimeout(1500); // Wait for JS init
    await page.evaluate(() => document.fonts.ready);
  });

  test('BATCH2-VISUAL-01-MEMORY-ACTIVE-MATCHED', async ({ page }) => {
    await page.evaluate(() => {
      document.getElementById('appSwitcher').style.display = 'none';
      document.getElementById('memoryApp').style.display = 'block';

      const grid = document.getElementById('gameGrid');
      // Inject deterministic production-equivalent markup
      grid.innerHTML = `
        <div class="m-card matched" data-index="0" aria-label="Card number 1">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="1">
              <div class="m-back-number">1</div>
              <div class="m-back-corner-bottom">1</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word A</div>
            </div>
          </div>
        </div>
        <div class="m-card matched" data-index="1" aria-label="Card number 2">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="2">
              <div class="m-back-number">2</div>
              <div class="m-back-corner-bottom">2</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word A</div>
            </div>
          </div>
        </div>
        <div class="m-card flipped" data-index="2" aria-label="Card number 3">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="3">
              <div class="m-back-number">3</div>
              <div class="m-back-corner-bottom">3</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word B</div>
            </div>
          </div>
        </div>
        <div class="m-card" data-index="3" aria-label="Card number 4">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="4">
              <div class="m-back-number">4</div>
              <div class="m-back-corner-bottom">4</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word B</div>
            </div>
          </div>
        </div>
      `;

      const matchCount = document.getElementById('matchCount');
      if (matchCount) matchCount.textContent = '1';

      const totalPairs = document.getElementById('totalPairs');
      if (totalPairs) totalPairs.textContent = '2';

      const matchMoves = document.getElementById('matchMoves');
      if (matchMoves) matchMoves.textContent = '1';

      grid.style.display = 'grid';
    });

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-memory-active-matched.png`, {
      maxDiffPixels: 0,
      animations: 'disabled',
    });
  });

  test('BATCH2-VISUAL-02-MEMORY-RESPONSIVE', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.evaluate(() => {
      document.getElementById('appSwitcher').style.display = 'none';
      document.getElementById('memoryApp').style.display = 'block';
      const grid = document.getElementById('gameGrid');
      grid.innerHTML = `
        <div class="m-card matched" data-index="0" aria-label="Card number 1">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="1">
              <div class="m-back-number">1</div>
              <div class="m-back-corner-bottom">1</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word A</div>
            </div>
          </div>
        </div>
        <div class="m-card" data-index="1" aria-label="Card number 2">
          <div class="m-card-inner">
            <div class="m-face m-back" data-seq="2">
              <div class="m-back-number">2</div>
              <div class="m-back-corner-bottom">2</div>
            </div>
            <div class="m-face m-front text-only">
              <div class="word">Word B</div>
            </div>
          </div>
        </div>
      `;
      grid.style.display = 'grid';
    });

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-memory-responsive.png`, {
      maxDiffPixels: 0,
      animations: 'disabled',
    });
  });

  test('BATCH2-VISUAL-03-SCRAMBLE-INITIAL-ACTIVE', async ({ page }) => {
    await page.evaluate(() => {
      document.getElementById('appSwitcher').style.display = 'none';
      document.getElementById('memoryApp').style.display = 'none';
      document.getElementById('scrambleApp').style.display = 'block';

      const countLabel = document.getElementById('countLabel');
      if (countLabel) countLabel.textContent = '1 / 10';

      const scrambledText = document.getElementById('scrambledText');
      if (scrambledText) {
        scrambledText.textContent = 'LLEOH';
        scrambledText.removeAttribute('style'); // ensure no inline colors
      }

      const answerText = document.getElementById('answerText');
      if (answerText) {
        answerText.textContent = 'HELLO';
        answerText.setAttribute('aria-hidden', 'true');
        answerText.removeAttribute('style');
        answerText.classList.remove('revealed');
      }
    });

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-scramble-initial-active.png`, {
      maxDiffPixels: 0,
      animations: 'disabled',
    });
  });

  test('BATCH2-VISUAL-04-SCRAMBLE-SOLVED-RESPONSIVE', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.evaluate(() => {
      document.getElementById('appSwitcher').style.display = 'none';
      document.getElementById('memoryApp').style.display = 'none';
      document.getElementById('scrambleApp').style.display = 'block';

      const countLabel = document.getElementById('countLabel');
      if (countLabel) countLabel.textContent = '10 / 10';

      const scrambledText = document.getElementById('scrambledText');
      if (scrambledText) {
        scrambledText.textContent = 'HELLO';
        scrambledText.removeAttribute('style');
      }

      const answerText = document.getElementById('answerText');
      if (answerText) {
        answerText.textContent = 'HELLO';
        answerText.removeAttribute('aria-hidden');
        answerText.removeAttribute('style');
        answerText.classList.add('revealed');
        answerText.style.display = 'block'; // Ensure it's shown
      }
    });

    await expect(page).toHaveScreenshot(`${SNAPSHOT_FAMILY}-scramble-solved-responsive.png`, {
      maxDiffPixels: 0,
      animations: 'disabled',
    });
  });
});
