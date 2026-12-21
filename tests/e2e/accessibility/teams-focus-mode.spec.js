/* global getComputedStyle */
import { test, expect } from '@playwright/test';
import path from 'path';
import { VERSION } from '../../../src/config/version.js';

const TARGET_URL = `file:///${path
  .resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`)
  .replace(/\\/g, '/')}`;

test.describe('Teams Live Board Smartboard / Focus Mode (v3.0.2)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.switcher-btn[data-target="teamsApp"]', { state: 'visible' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#teamsApp')).toBeVisible();
  });

  test('1. Toggling Focus Mode expands team cards, hides non-board UI, keeps App Switcher visible, and supports Give/Remove Star', async ({
    page,
  }) => {
    // Seed 2 teams like the classroom smartboard workflow
    await page.evaluate(() => {
      localStorage.setItem(
        'starboard_v1',
        JSON.stringify([
          { id: 't1', name: 'Team Alpha', color: '#475569', stars: 37 },
          { id: 't2', name: 'Team Beta', color: '#6b21a8', stars: 50 },
        ]),
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('.switcher-btn[data-target="teamsApp"]');

    const focusBtn = page.locator('#teamsFocusModeBtn');
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');

    const beforeCardBox = await page.locator('#scoreBoard .score-team-card').first().boundingBox();

    // Activate Focus Mode
    await focusBtn.click();
    await expect(page.locator('#teamsApp')).toHaveClass(/teams-focus-mode/);
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(focusBtn).toHaveText('Show Full UI');

    // Non-board UI hidden
    await expect(page.locator('#teamsApp .teams-header')).toBeHidden();
    await expect(page.locator('#rewardBank')).toBeHidden();
    await expect(page.locator('#teamsApp .teams-management-panel')).toBeHidden();

    // App Switcher stays visible and clickable
    const switcher = page.locator('#appSwitcher');
    await expect(switcher).toBeVisible();

    // Cards expand significantly & touch buttons are >= 64px tall
    const afterCardBox = await page.locator('#scoreBoard .score-team-card').first().boundingBox();
    const giveBtnBox = await page
      .locator('#scoreBoard .score-card-actions .score-btn.primary')
      .first()
      .boundingBox();
    expect(afterCardBox.width).toBeGreaterThan(beforeCardBox.width + 150);
    expect(afterCardBox.height).toBeGreaterThan(beforeCardBox.height + 100);
    expect(giveBtnBox.height).toBeGreaterThanOrEqual(60);

    // Give Star & Remove Star work cleanly in Focus Mode
    await page.locator('#scoreBoard .score-card-actions .score-btn.primary').first().click();
    await expect(page.locator('#scoreBig-t1')).toHaveText('38', { timeout: 2000 });
    await page.locator('#scoreBoard [data-score-action="remove"]').first().click();
    await expect(page.locator('#scoreBig-t1')).toHaveText('37', { timeout: 2000 });

    // Switch to Memory Game via App Switcher and back to Teams -> Focus Mode stays active
    await page.click('.switcher-btn[data-target="memoryApp"]');
    await expect(page.locator('#memoryApp')).toBeVisible();
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#teamsApp')).toHaveClass(/teams-focus-mode/);
  });

  test('2. Escape exits Focus Mode, persistence survives reload, and 360x640 has zero horizontal overflow', async ({
    page,
  }) => {
    const focusBtn = page.locator('#teamsFocusModeBtn');
    await focusBtn.click();
    await expect(page.locator('#teamsApp')).toHaveClass(/teams-focus-mode/);

    // Persists across reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#teamsApp')).toHaveClass(/teams-focus-mode/);
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');

    // Narrow viewport (360x640) has zero document horizontal overflow
    await page.setViewportSize({ width: 360, height: 640 });
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const app = document.getElementById('teamsApp');
      return {
        docOverflow: doc.scrollWidth > doc.clientWidth,
        appOverflow: app.scrollWidth > app.clientWidth,
        switcherDisplay: getComputedStyle(document.getElementById('appSwitcher')).display,
      };
    });
    expect(overflow.docOverflow).toBe(false);
    expect(overflow.appOverflow).toBe(false);
    expect(overflow.switcherDisplay).not.toBe('none');

    // Escape exits Focus Mode and restores focus to #teamsFocusModeBtn
    await page.keyboard.press('Escape');
    await expect(page.locator('#teamsApp')).not.toHaveClass(/teams-focus-mode/);
    await expect(page.locator('#rewardBank')).toBeVisible();
    await expect(focusBtn).toBeFocused();
    await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');
  });

  test('3. Red dot tracks last-starred team across turns, switches, and reload, and clears on reset', async ({
    page,
  }) => {
    await page.evaluate(() => {
      localStorage.setItem(
        'starboard_v1',
        JSON.stringify([
          { id: 't1', name: 'Team Alpha', color: '#475569', stars: 5 },
          { id: 't2', name: 'Team Beta', color: '#6b21a8', stars: 5 },
        ]),
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('.switcher-btn[data-target="teamsApp"]');

    // No dot before any star is given
    await expect(page.locator('#scoreBoard .score-team-card.last-starred')).toHaveCount(0);

    // Give star to Team Alpha -> dot appears on Team Alpha only
    await page.locator('#scoreBoard [data-score-action="give"][data-id="t1"]').click();
    await expect(page.locator('#scoreBig-t1')).toHaveText('6', { timeout: 2000 });
    await expect(page.locator('#scoreBoard .score-team-card.last-starred')).toHaveCount(1);
    await expect(page.locator('#scoreBoard .score-team-card').nth(0)).toHaveClass(/last-starred/);

    // Give star to Team Beta -> dot moves exclusively to Team Beta
    await page.locator('#scoreBoard [data-score-action="give"][data-id="t2"]').click();
    await expect(page.locator('#scoreBig-t2')).toHaveText('6', { timeout: 2000 });
    await expect(page.locator('#scoreBoard .score-team-card.last-starred')).toHaveCount(1);
    await expect(page.locator('#scoreBoard .score-team-card').nth(1)).toHaveClass(/last-starred/);

    // Switch to Memory and back, then reload -> dot persists on Team Beta
    await page.click('.switcher-btn[data-target="memoryApp"]');
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#scoreBoard .score-team-card').nth(1)).toHaveClass(/last-starred/);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#scoreBoard .score-team-card').nth(1)).toHaveClass(/last-starred/);

    // Reset clears the dot cleanly
    page.once('dialog', (d) => d.accept());
    await page.click('#teamsResetBtn');
    await expect(page.locator('#scoreBoard .score-team-card.last-starred')).toHaveCount(0);
  });
});
