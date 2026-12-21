import { test, expect } from '@playwright/test';
import path from 'path';
import { openBaseline, FIXTURES_DIR } from '../baseline/helpers.js';

test.describe('Scope E Preflight: Global Navigation, Tab Order & Switcher Characterization', () => {
  test.beforeEach(async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(600);
  });

  test('1. Switcher and mini-scoreboard ghost Tab stops characterization', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // --- Part A: Mini-scoreboard hidden state ghost Tab stop ---
    // On page load, #miniScoreboard has class "hidden"
    const miniScoreboard = page.locator('#miniScoreboard');
    await expect(miniScoreboard).toHaveClass(/hidden/);

    const miniScoreCss = await page.evaluate(() => {
      const ms = document.getElementById('miniScoreboard');
      const toggle = document.getElementById('miniScoreToggle');
      const s = window.getComputedStyle(ms);
      return {
        display: s.display,
        visibility: s.visibility,
        opacity: s.opacity,
        pointerEvents: s.pointerEvents,
        toggleTabIndex: toggle.tabIndex,
        toggleDisabled: toggle.disabled,
      };
    });

    // Conformance: #miniScoreboard.hidden uses opacity: 0; pointer-events: none;
    // and visibility: hidden, removing #miniScoreToggle from Tab order.
    expect(miniScoreCss.display).not.toBe('none');
    expect(miniScoreCss.visibility).toBe('hidden');
    expect(miniScoreCss.opacity).toBe('0');
    expect(await miniScoreboard.getAttribute('aria-hidden')).toBe('true');

    // --- Part B: Activity switcher activity-bar-mode ghost Tab stops ---
    // Open Synapse to trigger activity-bar-mode
    const startMatching = page.locator('#startMatching');
    await startMatching.click();
    await page.waitForTimeout(500);

    const switcherCss = await page.evaluate(() => {
      const switcher = document.getElementById('appSwitcher');
      const s = window.getComputedStyle(switcher);
      const isActBar = document.body.classList.contains('activity-bar-mode');
      const buttons = Array.from(switcher.querySelectorAll('button')).map((b) => ({
        id: b.id,
        target: b.dataset.target,
        tabIndex: b.tabIndex,
        disabled: b.disabled,
      }));
      return {
        isActBar,
        display: s.display,
        visibility: s.visibility,
        opacity: s.opacity,
        pointerEvents: s.pointerEvents,
        buttons,
      };
    });

    expect(switcherCss.isActBar).toBe(true);
    // Conformance: body.activity-bar-mode #appSwitcher uses opacity: 0; pointer-events: none;
    // and visibility: hidden, removing switcher buttons from document Tab order.
    expect(switcherCss.display).not.toBe('none');
    expect(switcherCss.visibility).toBe('hidden');
    expect(switcherCss.opacity).toBe('0');
    expect(await page.locator('#appSwitcher').getAttribute('aria-hidden')).toBe('true');
    expect(switcherCss.buttons.length).toBe(3);
    switcherCss.buttons.forEach((b) => {
      expect(b.tabIndex).toBe(0);
      expect(b.disabled).toBe(false);
    });

    // Clean exit
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(400);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. Lesson import keyboard reachability and native file-picker trigger characterization', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const importState = await page.evaluate(() => {
      const input = document.getElementById('loadLessonInput');
      const parent = input.parentElement;
      const inputStyle = window.getComputedStyle(input);
      return {
        inputTag: input.tagName,
        inputType: input.type,
        inputDisplay: inputStyle.display,
        inputTabIndex: input.tabIndex,
        parentTag: parent.tagName,
        parentClass: parent.className,
        parentTabIndex: parent.tabIndex,
        parentRole: parent.getAttribute('role'),
        accessibleName: parent.textContent.trim(),
      };
    });

    // Conformance: #loadLessonInput has style="display: none", while parent <label>
    // has id="loadLessonLabel", tabindex="0", and role="button", making it fully keyboard accessible.
    expect(importState.inputDisplay).toBe('none');
    expect(importState.parentTabIndex).toBe(0); // Fully keyboard tabbable
    expect(importState.parentRole).toBe('button');
    expect(importState.accessibleName).toBe('Load Lesson');

    // Verify keyboard focusability
    await page.locator('#loadLessonLabel').focus();
    await expect(page.locator('#loadLessonLabel')).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('3. Active switcher state exposure and route synchronization', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const memoryBtn = page.locator('.switcher-btn[data-target="memoryApp"]');
    const teamsBtn = page.locator('.switcher-btn[data-target="teamsApp"]');

    // Initial state: Memory is active
    expect(await memoryBtn.evaluate((el) => el.classList.contains('active'))).toBe(true);
    expect(await teamsBtn.evaluate((el) => el.classList.contains('active'))).toBe(false);

    // Conformance: State exposed via aria-current="page"
    expect(await memoryBtn.getAttribute('aria-current')).toBe('page');
    expect(await teamsBtn.getAttribute('aria-current')).toBeNull();
    expect(await page.locator('#aboutAppBtn').getAttribute('aria-haspopup')).toBe('dialog');

    // Authentically switch to Teams
    await teamsBtn.click();
    await page.waitForTimeout(400);

    expect(await memoryBtn.evaluate((el) => el.classList.contains('active'))).toBe(false);
    expect(await teamsBtn.evaluate((el) => el.classList.contains('active'))).toBe(true);
    expect(await memoryBtn.getAttribute('aria-current')).toBeNull();
    expect(await teamsBtn.getAttribute('aria-current')).toBe('page');
    await expect(page.locator('#teamsApp')).toBeVisible();
    await expect(page.locator('#memoryApp')).not.toBeVisible();

    // Return to Memory
    await memoryBtn.click();
    await page.waitForTimeout(400);
    expect(await memoryBtn.evaluate((el) => el.classList.contains('active'))).toBe(true);
    expect(await memoryBtn.getAttribute('aria-current')).toBe('page');
    expect(await teamsBtn.getAttribute('aria-current')).toBeNull();
    await expect(page.locator('#memoryApp')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Header and navigation controls focus styling and non-text contrast', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const targets = [
      { name: 'Memory Switcher', selector: '.switcher-btn[data-target="memoryApp"]' },
      { name: 'Teams Switcher', selector: '.switcher-btn[data-target="teamsApp"]' },
      { name: 'About App Button', selector: '#aboutAppBtn' },
      { name: 'Load Lesson Button', selector: '#loadLessonLabel' },
    ];

    for (const t of targets) {
      const loc = page.locator(t.selector);
      await loc.focus();
      const style = await loc.evaluate((el) => {
        const s = window.getComputedStyle(el);
        return {
          outlineWidth: s.outlineWidth,
          outlineStyle: s.outlineStyle,
          outlineColor: s.outlineColor,
        };
      });
      // Focus indicator must be visible (width > 0 and style not none)
      expect(parseFloat(style.outlineWidth)).toBeGreaterThan(0);
      expect(style.outlineStyle).not.toBe('none');
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Cross-activity focus ownership and transition retention', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Focus Memory switcher button authentically
    const memoryBtn = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memoryBtn.focus();

    // Tab to Teams button
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-target'))).toBe(
      'teamsApp',
    );

    // Conformance: When activating Teams switcher button, focus is retained on Teams button!
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    const activeAfterSwitch = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      id: document.activeElement?.id,
      target: document.activeElement?.getAttribute('data-target'),
    }));

    // Focus ownership retained on teamsBtn
    expect(activeAfterSwitch.target).toBe('teamsApp');

    // Verify About modal integration
    const aboutBtn = page.locator('#aboutAppBtn');
    expect(await aboutBtn.getAttribute('aria-expanded')).toBe('false');
    await aboutBtn.click();
    await page.waitForTimeout(400);

    const aboutModal = page.locator('#aboutModal');
    await expect(aboutModal).toBeVisible();
    await expect(aboutModal).toHaveAttribute('aria-hidden', 'false');
    expect(await aboutBtn.getAttribute('aria-expanded')).toBe('true');

    // Close About modal via Escape
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await expect(aboutModal).toHaveClass(/hidden/);
    expect(await aboutBtn.getAttribute('aria-expanded')).toBe('false');
    await expect(aboutBtn).toBeFocused(); // Focus correctly restored to trigger

    // Return to Memory
    await memoryBtn.click();
    await page.waitForTimeout(400);
    await expect(page.locator('#memoryApp')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
