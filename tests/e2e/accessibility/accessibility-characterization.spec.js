import { test, expect } from '@playwright/test';
import path from 'path';
import { openBaseline, FIXTURES_DIR } from '../baseline/helpers.js';

test.describe('Accessibility Focus Traps and Restoration', () => {
  test.beforeEach(async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(1000);
  });

  test('About Modal traps focus and restores it on close', async ({ page }) => {
    const aboutBtn = page.locator('#aboutAppBtn');
    await aboutBtn.click();

    const modal = page.locator('#aboutModal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('role', 'dialog');
    await expect(modal).toHaveAttribute('aria-modal', 'true');
    await expect(modal).toHaveAttribute('aria-label', 'About this application');

    // The trap should auto-focus the first element (close button)
    const closeBtn = page.locator('#aboutCloseBtn');
    await expect(closeBtn).toBeFocused();

    // Trap validation
    await page.keyboard.press('Tab');
    await expect(closeBtn).toBeFocused(); // Only one focusable element

    // Press Escape
    await page.keyboard.press('Escape');
    await expect(modal).not.toBeVisible();

    // Focus should be restored to aboutBtn
    await expect(aboutBtn).toBeFocused();
  });

  test('Memory exit restores focus', async ({ page }) => {
    const startBtn = page.locator('#startGame');
    await expect(startBtn).not.toBeDisabled();
    await startBtn.click();

    await expect(page.locator('#memoryBoard')).toBeVisible();
    const exitBtn = page.locator('#exitMemory');
    await exitBtn.click();

    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(startBtn).toBeFocused();
  });

  test('Casino review overlay traps focus and restores it', async ({ page }) => {
    const startBtn = page.locator('#startCasino');
    await startBtn.click();

    const reviewBtn = page.locator('#reviewCards');
    await reviewBtn.click();

    const overlay = page.locator('#casinoReviewOverlay');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute('role', 'dialog');
    await expect(overlay).toHaveAttribute('aria-modal', 'true');

    // Wait for the 50ms focus-trap timer (casino.js:121) to fire before asserting focus.
    // The trap is intentionally delayed; without this wait the assertion races the timer.
    await page.waitForTimeout(100);

    // Close using close button
    const closeReviewBtn = page.locator('#closeReviewCards');
    await expect(closeReviewBtn).toBeVisible();
    await expect(closeReviewBtn).toBeFocused();

    // Test Escape key
    await page.keyboard.press('Escape');
    await expect(overlay).not.toBeVisible();

    // Focus should be restored to reviewBtn
    await expect(reviewBtn).toBeFocused();
  });

  test('Scramble teacher modal traps focus and restores it', async ({ page }) => {
    // Launch Scramble from Memory setup
    const startBtn = page.locator('#startScramble');
    await startBtn.click();

    const teacherBtn = page.locator('#teacherBtn');
    await expect(teacherBtn).toBeVisible();
    await teacherBtn.click();

    const modal = page.locator('#teacherModal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('role', 'dialog');
    await expect(modal).toHaveAttribute('aria-modal', 'true');

    const closeBtn = page.locator('#closeTeacherBtn');
    await expect(closeBtn).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(modal).not.toBeVisible();

    await expect(teacherBtn).toBeFocused();
  });

  test('Synapse completion overlay traps focus and restores it', async ({ page }) => {
    const startBtn = page.locator('#startMatching');
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    const board = page.locator('#matchingBoard');
    await expect(board).toBeVisible();

    // Play one round to trigger completion
    const words = page.locator('.syn-word:not(.resolved)');
    await words.first().waitFor({ state: 'visible' });
    const count = await words.count();

    for (let i = 0; i < count; i++) {
      const word = words.first();
      const pairId = await word.getAttribute('data-pair-id');
      await word.click();
      const picture = page.locator(`.syn-picture[data-pair-id="${pairId}"]`);
      await picture.click();
      // Wait for lock to clear
      await page.waitForTimeout(600);
    }

    const overlay = page.locator('#matchingCompleteOverlay');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute('role', 'dialog');
    await expect(overlay).toHaveAttribute('aria-modal', 'true');

    // Test Escape key handling
    await page.keyboard.press('Escape');

    // Trap hides the board and exits
    await expect(board).not.toBeVisible();

    // Focus restores to #startMatching
    await expect(startBtn).toBeFocused();
  });
});
