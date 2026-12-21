/**
 * Baseline Characterization: Memory Game
 *
 * Characterizes Memory setup, game start, card rendering, matching,
 * Peek behavior, and exit.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline, SCREENSHOTS_DIR } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

/** Import small fixture and enable game start */
async function loadLesson(page) {
  const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
  await page.locator('#loadLessonInput').setInputFiles(fixture);
  await page.waitForTimeout(1000);
}

test.describe('Memory Baseline Characterization', () => {
  test('lesson pairs appear in setup view', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);
    const pairsContainer = page.locator('#pairsContainer');
    const pairCards = pairsContainer.locator('.pair');
    expect(await pairCards.count()).toBeGreaterThanOrEqual(1);
  });

  test('game starts and cards render', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Start the memory game
    const startBtn = page.locator('#startGame');
    await expect(startBtn).not.toBeDisabled();
    await startBtn.click();
    await page.waitForTimeout(1000);

    // Memory board should be visible
    const memoryBoard = page.locator('#memoryBoard');
    await expect(memoryBoard).toBeVisible();

    // Cards should be rendered
    const cards = memoryBoard.locator('.m-card');
    expect(await cards.count()).toBeGreaterThanOrEqual(2);

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'memory-active.png') });
  });

  test('cards can be flipped', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);
    await page.locator('#startGame').click();
    await page.waitForTimeout(1000);

    const cards = page.locator('#memoryBoard .m-card');
    const cardCount = await cards.count();
    if (cardCount >= 2) {
      await cards.nth(0).click();
      await page.waitForTimeout(300);
      // Check if the first card has a "flipped" class or similar state change
      const firstCardClasses = await cards.nth(0).getAttribute('class');
      // Document whatever state the card is in after clicking
      console.log(`[MEMORY CHARACTERIZATION] Card 0 class after click: ${firstCardClasses}`);
    }
  });

  test('Peek button availability', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);
    await page.locator('#startGame').click();
    await page.waitForTimeout(1000);

    // Look for peek button
    const peekBtn = page.locator('#peekBtn');
    const peekExists = (await peekBtn.count()) > 0;
    console.log(`[MEMORY CHARACTERIZATION] Peek button exists: ${peekExists}`);
    if (peekExists) {
      const isDisabled = await peekBtn.getAttribute('disabled');
      console.log(`[MEMORY CHARACTERIZATION] Peek button disabled: ${isDisabled !== null}`);
    }
  });

  test('exit returns to setup', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);
    await page.locator('#startGame').click();
    await page.waitForTimeout(1000);

    // Look for an exit/back button in the memory game controls
    const exitBtn = page.locator(
      '#exitMemory, #backToSetup, .memory-controls-bar button:has-text("Exit"), .memory-controls-bar button:has-text("Back")',
    );
    if ((await exitBtn.count()) > 0) {
      await exitBtn.first().click();
      await page.waitForTimeout(500);
      // Should return to setup state
      const memoryBoard = page.locator('#memoryBoard');
      const boardVisible = await memoryBoard.isVisible().catch(() => false);
      console.log(`[MEMORY CHARACTERIZATION] Board visible after exit: ${boardVisible}`);
    } else {
      console.log('[MEMORY CHARACTERIZATION] No exit button found in memory game controls');
    }
  });
});
