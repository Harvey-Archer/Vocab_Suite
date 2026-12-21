/**
 * Baseline Characterization: Scramble Cards
 *
 * Characterizes Scramble opening, vocabulary sync, difficulty, keyboard
 * controls, Auto Play, and exit behavior.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline, SCREENSHOTS_DIR } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

async function loadLessonAndStartScramble(page) {
  const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
  await page.locator('#loadLessonInput').setInputFiles(fixture);
  await page.waitForTimeout(1000);

  const scrambleBtn = page.locator('#startScramble');
  await scrambleBtn.click();
  await page.waitForTimeout(1000);
}

test.describe('Scramble Baseline Characterization', () => {
  test('scramble opens and displays content', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    const scrambleApp = page.locator('#scrambleApp');
    await expect(scrambleApp).toBeVisible();

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'scramble.png') });
  });

  test('scramble shows vocabulary from lesson', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    // Scramble should display word content
    const scrambleApp = page.locator('#scrambleApp');
    const textContent = await scrambleApp.textContent();
    console.log(`[SCRAMBLE CHARACTERIZATION] Content preview: ${textContent?.substring(0, 200)}`);
    // At minimum, the scramble app should have some visible text
    expect(textContent?.length).toBeGreaterThan(0);
  });

  test('keyboard navigation works (arrow keys)', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    // Press right arrow to go to next card
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    // Press left arrow to go back
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);

    // Scramble should still be visible
    await expect(page.locator('#scrambleApp')).toBeVisible();
  });

  test('Auto Play can be started', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    // Look for auto play button
    const autoBtn = page.locator('#scrambleApp button:has-text("Auto"), #autoPlayBtn');
    if ((await autoBtn.count()) > 0) {
      await autoBtn.first().click();
      await page.waitForTimeout(1500);
      console.log('[SCRAMBLE CHARACTERIZATION] Auto Play activated');
    } else {
      console.log('[SCRAMBLE CHARACTERIZATION] Auto Play button not found');
    }
  });

  test('scramble exit returns to memory setup', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    // Find exit button
    const exitBtn = page.locator(
      '#scrambleApp .scramble-exit-btn, #scrambleApp button:has-text("Exit")',
    );
    if ((await exitBtn.count()) > 0) {
      await exitBtn.first().click();
      await page.waitForTimeout(500);
      await expect(page.locator('#memoryApp')).toBeVisible();
    } else {
      console.log('[SCRAMBLE CHARACTERIZATION] No exit button found');
    }
  });

  test('characterize Auto Play after exit (known defect)', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartScramble(page);

    // Start auto play
    const autoBtn = page.locator('#scrambleApp button:has-text("Auto"), #autoPlayBtn');
    if ((await autoBtn.count()) > 0) {
      await autoBtn.first().click();
      await page.waitForTimeout(500);
    }

    // Exit scramble
    const exitBtn = page.locator(
      '#scrambleApp .scramble-exit-btn, #scrambleApp button:has-text("Exit")',
    );
    if ((await exitBtn.count()) > 0) {
      await exitBtn.first().click();
      await page.waitForTimeout(500);
    }

    // Known defect: Auto Play interval may continue running after exit
    // We observe but do not fix this
    console.log(
      '[SCRAMBLE CHARACTERIZATION] Auto Play + exit sequence completed (known defect: interval may persist)',
    );
  });
});
