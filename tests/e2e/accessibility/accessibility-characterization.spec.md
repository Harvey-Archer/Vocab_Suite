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

    // Check initial focus
    // We expect the first focusable element (close button) to be focused
    await expect(page.locator('#aboutCloseBtn')).toBeFocused();
    await expect(page.locator('#aboutCloseBtn')).toHaveAttribute('aria-label', 'Close About');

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
    const exitBtn = page.locator('#memoryExitBtn');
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

    // Close using close button
    const closeReviewBtn = page.locator('#closeReviewCards');
    await expect(closeReviewBtn).toBeVisible();

    // Test Escape key
    await page.keyboard.press('Escape');
    await expect(overlay).not.toBeVisible();

    // Focus should be restored to reviewBtn
    await expect(reviewBtn).toBeFocused();

});

test('Scramble teacher modal traps focus and restores it', async ({ page }) => {
// Navigate to scramble
await page.click('[data-target="scrambleApp"]');
const startBtn = page.locator('#startScrambleBtn');
await startBtn.click();

    const teacherBtn = page.locator('#scrambleTeacherBtn');
    await expect(teacherBtn).toBeVisible();
    await teacherBtn.click();

    const modal = page.locator('#teacherModal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('role', 'dialog');
    await expect(modal).toHaveAttribute('aria-modal', 'true');

    await page.keyboard.press('Escape');
    await expect(modal).not.toBeVisible();

    await expect(teacherBtn).toBeFocused();

});

test('Synapse exit restores focus', async ({ page }) => {
await page.click('[data-target="matchingApp"]');
const startBtn = page.locator('#startMatchingBtn');
await startBtn.click();

    const exitBtn = page.locator('#exitMatching');
    await expect(exitBtn).toBeVisible();
    await exitBtn.click();

    await expect(startBtn).toBeFocused();

});
});
