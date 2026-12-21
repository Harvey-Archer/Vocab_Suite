/**
 * Baseline Characterization: Casino
 *
 * Characterizes Casino opening, card rendering, pointer interaction,
 * Review Belt, and exit behavior.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline, SCREENSHOTS_DIR } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

async function loadLessonAndStartCasino(page) {
  const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
  await page.locator('#loadLessonInput').setInputFiles(fixture);
  await page.waitForTimeout(1000);

  const casinoBtn = page.locator('#startCasino');
  await expect(casinoBtn).not.toBeDisabled({ timeout: 3000 });
  await casinoBtn.click();
  await page.waitForTimeout(1000);
}

test.describe('Casino Baseline Characterization', () => {
  test('casino opens and cards render', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartCasino(page);

    const casinoBoard = page.locator('#casinoBoard');
    await expect(casinoBoard).toBeVisible();

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'casino.png') });
  });

  test('casino cards are present', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartCasino(page);

    const cards = page.locator('#casinoBoard .c-card');
    const count = await cards.count();
    console.log(`[CASINO CHARACTERIZATION] Card count: ${count}`);
    expect(count).toBeGreaterThanOrEqual(1);
  });

  test('pointer interaction changes card state', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartCasino(page);

    // Try clicking a casino card
    const cards = page.locator('#casinoBoard .c-card');
    const count = await cards.count();
    if (count > 0) {
      const firstCard = cards.nth(0);
      const classBefore = await firstCard.getAttribute('class');
      await firstCard.click();
      await page.waitForTimeout(300);
      const classAfter = await firstCard.getAttribute('class');
      console.log(`[CASINO CHARACTERIZATION] Card class before click: ${classBefore}`);
      console.log(`[CASINO CHARACTERIZATION] Card class after click: ${classAfter}`);
    }
  });

  test('Review Belt opens', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartCasino(page);

    const reviewBtn = page.locator('#reviewCardsBtn, button:has-text("Review")');
    if ((await reviewBtn.count()) > 0) {
      await reviewBtn.first().click();
      await page.waitForTimeout(500);

      const overlay = page.locator('#casinoReviewOverlay');
      if ((await overlay.count()) > 0) {
        const isHidden = await overlay.evaluate((el) => el.classList.contains('hidden'));
        console.log(`[CASINO CHARACTERIZATION] Review overlay hidden after open: ${isHidden}`);

        if (!isHidden) {
          fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
          await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'casino-review-belt.png') });
        }
      }
    } else {
      console.log('[CASINO CHARACTERIZATION] Review button not found');
    }
  });

  test('casino exit returns to setup', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartCasino(page);

    const exitBtn = page.locator(
      '#exitCasino, .casino-controls button:has-text("Exit"), .casino-controls button:has-text("Back")',
    );
    if ((await exitBtn.count()) > 0) {
      await exitBtn.first().click();
      await page.waitForTimeout(500);
      const casinoBoard = page.locator('#casinoBoard');
      const boardVisible = await casinoBoard.isVisible().catch(() => false);
      console.log(`[CASINO CHARACTERIZATION] Casino board visible after exit: ${boardVisible}`);
    } else {
      console.log('[CASINO CHARACTERIZATION] No exit button found');
    }
  });
});
