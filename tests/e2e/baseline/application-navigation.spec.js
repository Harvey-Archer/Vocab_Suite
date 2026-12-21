/**
 * Baseline Characterization: Application Navigation
 *
 * Tests that each activity can be opened and exited through the V2.6.6
 * navigation controls. Also captures screenshots per activity.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_VIEWPORT, openBaseline, switchToActivity, SCREENSHOTS_DIR } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

test.describe('Activity Navigation Characterization', () => {
  test('Memory setup is visible on startup', async ({ page }) => {
    await openBaseline(page);
    const memoryApp = page.locator('#memoryApp');
    await expect(memoryApp).toBeVisible();
  });

  test('Teams activity opens and returns to Memory', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');
    const teamsApp = page.locator('#teamsApp');
    await expect(teamsApp).toBeVisible();

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'teams.png') });

    // Return to Memory
    await switchToActivity(page, 'Memory Game');
    await expect(page.locator('#memoryApp')).toBeVisible();
  });

  test('About dialog opens and closes', async ({ page }) => {
    await openBaseline(page);
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(500);
    const aboutModal = page.locator('#aboutModal');
    await expect(aboutModal).not.toHaveClass(/hidden/);

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'representative-dialog.png') });

    // Close
    await page.click('#aboutCloseBtn');
    await page.waitForTimeout(300);
    await expect(aboutModal).toHaveClass(/hidden/);
  });

  test('Teams can be opened again after returning', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');
    await expect(page.locator('#teamsApp')).toBeVisible();
    await switchToActivity(page, 'Memory Game');
    await expect(page.locator('#memoryApp')).toBeVisible();
    await switchToActivity(page, 'Teams');
    await expect(page.locator('#teamsApp')).toBeVisible();
  });
});
