/**
 * Baseline Characterization: Teams Starboard
 *
 * Characterizes Teams rendering, star addition/removal, persistence,
 * mini-scoreboard, and reward state.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_VIEWPORT, openBaseline, switchToActivity, SCREENSHOTS_DIR } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

test.describe('Teams Baseline Characterization', () => {
  test('teams view opens with no teams initially', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');

    const teamsApp = page.locator('#teamsApp');
    await expect(teamsApp).toBeVisible();

    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'teams.png') });
  });

  test('can add a team', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');

    // Type a team name
    const nameInput = page.locator('#scoreTeamName');
    if ((await nameInput.count()) > 0) {
      await nameInput.first().fill('Test Team');
      const addBtn = page.locator('#scoreAddTeam');
      if ((await addBtn.count()) > 0) {
        await addBtn.first().click();
        await page.waitForTimeout(500);
      }
    }

    // Verify a team row appeared
    const teamRows = page.locator('#teamsApp .team-row, #teamsApp [class*="team"]');
    const count = await teamRows.count();
    console.log(`[TEAMS CHARACTERIZATION] Team rows after add: ${count}`);
  });

  test('star can be added and removed', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');

    // Add a team first
    const nameInput = page.locator('#scoreTeamName');
    if ((await nameInput.count()) > 0) {
      await nameInput.first().fill('Star Test');
      const addBtn = page.locator('#scoreAddTeam');
      if ((await addBtn.count()) > 0) {
        await addBtn.first().click();
        await page.waitForTimeout(500);
      }
    }

    // Add a star
    const giveBtn = page.locator('[data-score-action="give"]');
    if ((await giveBtn.count()) > 0) {
      await giveBtn.first().click();
      await page.waitForTimeout(500);
      console.log('[TEAMS CHARACTERIZATION] Star given');
    }

    // Remove a star
    const removeBtn = page.locator('[data-score-action="remove"]');
    if ((await removeBtn.count()) > 0) {
      await removeBtn.first().click();
      await page.waitForTimeout(500);
      console.log('[TEAMS CHARACTERIZATION] Star removed');
    }

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'teams-reward-state.png') });
  });

  test('teams persist after page reload', async ({ page }) => {
    await openBaseline(page);
    await switchToActivity(page, 'Teams');

    // Add a team
    const nameInput = page.locator('#scoreTeamName');
    if ((await nameInput.count()) > 0) {
      await nameInput.first().fill('Persist Test');
      const addBtn = page.locator('#scoreAddTeam');
      if ((await addBtn.count()) > 0) {
        await addBtn.first().click();
        await page.waitForTimeout(500);
      }
    }

    // Reload and check if team persists
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await switchToActivity(page, 'Teams');

    // Check localStorage
    const storedValue = await page.evaluate(() => localStorage.getItem('starboard_v1'));
    console.log(
      `[TEAMS CHARACTERIZATION] starboard_v1 after reload: ${storedValue?.substring(0, 200)}`,
    );
  });

  test('mini-scoreboard visibility', async ({ page }) => {
    await openBaseline(page);

    // Mini-scoreboard should be in the DOM
    const miniScoreboard = page.locator('#miniScoreboard');
    const exists = (await miniScoreboard.count()) > 0;
    console.log(`[TEAMS CHARACTERIZATION] Mini-scoreboard exists: ${exists}`);
    if (exists) {
      const isVisible = await miniScoreboard.isVisible();
      console.log(`[TEAMS CHARACTERIZATION] Mini-scoreboard visible: ${isVisible}`);
    }
  });
});
