/**
 * Baseline Characterization: Dialogs
 *
 * Characterizes About modal open/close, Escape behavior, and focus
 * behavior (known accessibility limitation).
 */
import { test, expect } from '@playwright/test';
import { BASELINE_VIEWPORT, openBaseline } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

test.describe('Dialogs Baseline Characterization', () => {
  test('About modal opens on button click', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(500);

    const modal = page.locator('#aboutModal');
    await expect(modal).not.toHaveClass(/hidden/);
  });

  test('About modal closes on close button', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(300);
    await page.click('#aboutCloseBtn');
    await page.waitForTimeout(300);

    const modal = page.locator('#aboutModal');
    await expect(modal).toHaveClass(/hidden/);
  });

  test('About modal closes on backdrop click', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(300);

    // Click the modal backdrop (the modal element itself, outside the panel)
    await page.locator('#aboutModal').click({ position: { x: 10, y: 10 } });
    await page.waitForTimeout(300);

    const modal = page.locator('#aboutModal');
    await expect(modal).toHaveClass(/hidden/);
  });

  test('characterize Escape key behavior on About modal', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(300);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    const modal = page.locator('#aboutModal');
    const hasHidden = await modal.evaluate((el) => el.classList.contains('hidden'));
    console.log(`[DIALOG CHARACTERIZATION] About modal hidden after Escape: ${hasHidden}`);
    // Known limitation: Escape may not be handled by V2.6.6
  });

  test('characterize focus movement into modal (known limitation)', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(300);

    // Check where focus is
    const activeElementTag = await page.evaluate(() => document.activeElement?.tagName);
    const activeElementId = await page.evaluate(() => document.activeElement?.id);
    console.log(
      `[DIALOG CHARACTERIZATION] Active element after open: ${activeElementTag}#${activeElementId}`,
    );
    // Known accessibility limitation: focus may not be moved into the modal
  });

  test('characterize focus restoration after close (known limitation)', async ({ page }) => {
    await openBaseline(page);

    // Record what had focus before
    const beforeId = await page.evaluate(() => document.activeElement?.id);
    console.log(`[DIALOG CHARACTERIZATION] Focus before open: ${beforeId}`);

    await page.click('#aboutAppBtn');
    await page.waitForTimeout(300);
    await page.click('#aboutCloseBtn');
    await page.waitForTimeout(300);

    const afterId = await page.evaluate(() => document.activeElement?.id);
    console.log(`[DIALOG CHARACTERIZATION] Focus after close: ${afterId}`);
    // Known accessibility limitation: focus may not return to trigger element
  });
});
