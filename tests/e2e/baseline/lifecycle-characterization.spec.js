// @ts-check
/* global getComputedStyle */
import { test, expect } from '@playwright/test';
import path from 'path';
import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

/**
 * Loads a lesson fixture into the application.
 */
async function loadLesson(page) {
  const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
  await page.locator('#loadLessonInput').setInputFiles(fixture);
  await page.waitForTimeout(1000);
}

/**
 * Loads a lesson and starts Synapse.
 */
async function loadLessonAndStartSynapse(page) {
  await loadLesson(page);
  await page.locator('#startMatching').click();
  await page.waitForTimeout(1500);
}

/**
 * Checkpoint 6 — Lifecycle characterization tests.
 *
 * These tests document the current entry / exit / re-entry / cleanup
 * behaviour of every activity so that Checkpoint 7 module extractions
 * can be verified against this baseline.
 *
 * No application code is modified by these tests.
 */

test.describe('Lifecycle Characterization', () => {
  // ── Memory ──────────────────────────────────────────────────────────

  test('LC-MEM-01: Memory re-entry produces a single #memoryBoard', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Start → exit → start again
    await page.locator('#startGame').click();
    await page.waitForTimeout(800);
    await page.locator('#exitMemory').click();
    await page.waitForTimeout(400);
    await page.locator('#startGame').click();
    await page.waitForTimeout(800);

    expect(await page.locator('#memoryBoard').count()).toBe(1);
  });

  test('LC-MEM-02: Memory exit clears the game grid', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    await page.locator('#startGame').click();
    await page.waitForTimeout(800);

    // Cards should be present
    const cardsBefore = await page.locator('#gameGrid .m-card').count();
    expect(cardsBefore).toBeGreaterThan(0);

    await page.locator('#exitMemory').click();
    await page.waitForTimeout(400);

    const cardsAfter = await page.locator('#gameGrid .m-card').count();
    expect(cardsAfter).toBe(0);
  });

  // ── Synapse ─────────────────────────────────────────────────────────

  test('LC-SYN-01: Synapse re-entry clears old permanent paths', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);

    // Exit
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);

    // Re-enter
    await page.locator('#startMatching').click();
    await page.waitForTimeout(1500);

    // Permanent SVG layer should be empty (no leftover paths)
    const permanentPaths = await page.locator('#matchingPermanentSvg path').count();
    expect(permanentPaths).toBe(0);
  });

  test('LC-SYN-02: Synapse exit cancels render loop (board hidden)', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);

    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);

    const boardDisplay = await page
      .locator('#matchingBoard')
      .evaluate((el) => getComputedStyle(el).display);
    expect(boardDisplay).toBe('none');
  });

  // ── Casino ──────────────────────────────────────────────────────────

  test('LC-CAS-01: Casino exit hides board and returns to setup', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Start casino
    await page.locator('#startCasino').click();
    await page.waitForTimeout(1000);
    await expect(page.locator('#casinoBoard')).toBeVisible();

    // Exit
    await page.locator('#exitCasino').click();
    await page.waitForTimeout(500);

    const boardDisplay = await page
      .locator('#casinoBoard')
      .evaluate((el) => getComputedStyle(el).display);
    expect(boardDisplay).toBe('none');
  });

  test('LC-CAS-02: Casino re-entry clears old cards', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Start → exit → start
    await page.locator('#startCasino').click();
    await page.waitForTimeout(1000);
    const cardsBefore = await page.locator('#casinoBoard .c-card').count();

    await page.locator('#exitCasino').click();
    await page.waitForTimeout(500);

    await page.locator('#startCasino').click();
    await page.waitForTimeout(1000);
    const cardsAfter = await page.locator('#casinoBoard .c-card').count();

    // Should have same count (old cleared, new created)
    expect(cardsAfter).toBe(cardsBefore);
  });

  test('LC-CAS-03: Casino review overlay is closed on exit', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    await page.locator('#startCasino').click();
    await page.waitForTimeout(500);

    // Open review overlay
    await page.locator('#reviewCards').click();
    await page.waitForTimeout(300);

    // Ensure it's open
    let overlayHidden = await page
      .locator('.casino-review-overlay')
      .evaluate((el) => el.classList.contains('hidden'));
    expect(overlayHidden).toBe(false);

    // Force exit click while overlay is covering the UI
    await page.locator('#exitCasino').click({ force: true });
    await page.waitForTimeout(300);

    // Ensure it's closed
    overlayHidden = await page
      .locator('.casino-review-overlay')
      .evaluate((el) => el.classList.contains('hidden'));
    expect(overlayHidden).toBe(true);
  });

  // ── Scramble ────────────────────────────────────────────────────────

  test('LC-SCR-01: Scramble exit returns to memory setup', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Navigate to scramble
    const startScrambleBtn = page.locator('#startScramble');
    if ((await startScrambleBtn.count()) > 0) {
      await startScrambleBtn.click();
      await page.waitForTimeout(500);
      await expect(page.locator('#scrambleApp')).toBeVisible();

      // Exit
      const exitBtn = page.locator('#exitScramble');
      if ((await exitBtn.count()) > 0) {
        await exitBtn.click();
        await page.waitForTimeout(500);
        await expect(page.locator('#memoryApp')).toBeVisible();

        const scrambleDisplay = await page
          .locator('#scrambleApp')
          .evaluate((el) => getComputedStyle(el).display);
        expect(scrambleDisplay).toBe('none');
      }
    }
  });

  test('LC-SCR-02: Scramble auto-play interval cleared on exit (defect corrected)', async ({
    page,
  }) => {
    await openBaseline(page);
    await loadLesson(page);

    const startScrambleBtn = page.locator('#startScramble');
    if ((await startScrambleBtn.count()) === 0) return;
    await startScrambleBtn.click();
    await page.waitForTimeout(500);

    // Start auto play
    const autoBtn = page.locator('#autoBtn');
    if ((await autoBtn.count()) > 0) {
      await autoBtn.click();
      await page.waitForTimeout(300);

      // Exit scramble
      const exitBtn = page.locator('#exitScramble');
      await exitBtn.click();
      await page.waitForTimeout(500);

      // Re-enter scramble
      await startScrambleBtn.click();
      await page.waitForTimeout(500);

      // Assert correction: button should be "Auto Play" (interval was cleared)
      const textAfter = await autoBtn.textContent();
      expect(textAfter).toBe('Auto Play');
    }
  });

  // ── Activity Switching ──────────────────────────────────────────────

  test('LC-SWITCH-01: Only one activity visible at a time after switching', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    // Memory should be visible initially
    await expect(page.locator('#memoryApp')).toBeVisible();

    // Switch to teams
    await page.locator('.switcher-btn[data-target="teamsApp"]').click();
    await page.waitForTimeout(300);

    const memoryDisplay = await page
      .locator('#memoryApp')
      .evaluate((el) => getComputedStyle(el).display);
    expect(memoryDisplay).toBe('none');
    await expect(page.locator('#teamsApp')).toBeVisible();

    // Switch back to memory
    await page.locator('.switcher-btn[data-target="memoryApp"]').click();
    await page.waitForTimeout(300);

    await expect(page.locator('#memoryApp')).toBeVisible();
    const teamsDisplay = await page
      .locator('#teamsApp')
      .evaluate((el) => getComputedStyle(el).display);
    expect(teamsDisplay).toBe('none');
  });

  // ── Cleanup Idempotence ─────────────────────────────────────────────

  test('LC-IDEM-01: Double-exit Synapse does not throw', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);

    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.locator('#exitMatching').click();
    await page.waitForTimeout(300);

    // Clicking exit again when already exited should not throw
    await page
      .locator('#exitMatching')
      .click({ force: true })
      .catch(() => {});
    await page.waitForTimeout(300);

    expect(errors.length).toBe(0);
  });

  test('LC-IDEM-02: Multiple Memory start-exit cycles produce no errors', async ({ page }) => {
    await openBaseline(page);
    await loadLesson(page);

    const errors = [];
    page.on('pageerror', (err) => {
      console.error('PAGE ERROR:', err.message);
      errors.push(err.message);
    });

    for (let i = 0; i < 3; i++) {
      await page.locator('#startGame').click();
      await page.waitForTimeout(600);
      await page.locator('#exitMemory').click();
      await page.waitForTimeout(400);
    }

    expect(errors.length).toBe(0);
  });
});
