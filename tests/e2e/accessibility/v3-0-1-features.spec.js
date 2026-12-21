/* global Event, requestAnimationFrame, atob, File, DataTransfer, ClipboardEvent, setTimeout */
import { test, expect } from '@playwright/test';
import path from 'path';
import { VERSION } from '../../../src/config/version.js';

const TARGET_URL = `file:///${path
  .resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`)
  .replace(/\\/g, '/')}`;
const FIXTURE_PATH = path.resolve('baseline/fixtures/lesson-v2.6.6-small.json');

test.describe('v3.0.1 Feature Enhancements', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#loadLessonInput', { state: 'attached' });
  });

  test('1. Layered Escape closes Casino Review Overlay first, then exits Casino Shuffle', async ({
    page,
  }) => {
    await page.setInputFiles('#loadLessonInput', FIXTURE_PATH);
    await expect(page.locator('#startCasino')).toBeEnabled();

    await page.click('#startCasino');
    const casinoBoard = page.locator('#casinoBoard');
    await expect(casinoBoard).toBeVisible();

    // Open inner Review Overlay -> first Escape closes overlay only
    await page.click('#reviewCards');
    const overlay = page.locator('#casinoReviewOverlay');
    await expect(overlay).toBeVisible();
    await page.waitForTimeout(300);

    await page.keyboard.press('Escape');
    await expect(overlay).toHaveClass(/hidden/);
    await expect(casinoBoard).toBeVisible();
    await expect(page.locator('#reviewCards')).toBeFocused();

    // Second Escape exits Casino Shuffle cleanly and restores focus to #startCasino
    await page.keyboard.press('Escape');
    await expect(casinoBoard).not.toBeVisible();
    await expect(page.locator('#startCasino')).toBeFocused();
  });

  test('2. Layered Escape closes Scramble Teacher Panel first, then exits Scramble Cards', async ({
    page,
  }) => {
    await page.click('#startScramble');
    const scrambleApp = page.locator('#scrambleApp');
    await expect(scrambleApp).toBeVisible();

    // Open inner Teacher Panel -> first Escape closes modal only
    await page.click('#teacherBtn');
    const teacherModal = page.locator('#teacherModal');
    await expect(teacherModal).toBeVisible();
    await page.waitForTimeout(360);

    await page.keyboard.press('Escape');
    await expect(teacherModal).toHaveClass(/hidden/);
    await expect(scrambleApp).toBeVisible();
    await expect(page.locator('#teacherBtn')).toBeFocused();

    // Second Escape exits Scramble Cards cleanly and restores focus to #startScramble
    await page.keyboard.press('Escape');
    await expect(scrambleApp).not.toBeVisible();
    await expect(page.locator('#startScramble')).toBeFocused();
  });

  test('3. App Switcher counter-scales inversely on zoom resize changes', async ({ page }) => {
    const initialScale = await page.evaluate(() =>
      document.getElementById('appSwitcher').style.getPropertyValue('--switcher-inv-scale'),
    );
    expect(initialScale).toBe('1');

    const zoomedScale = await page.evaluate(async () => {
      Object.defineProperty(window, 'devicePixelRatio', {
        configurable: true,
        get: () => 2,
      });
      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return document.getElementById('appSwitcher').style.getPropertyValue('--switcher-inv-scale');
    });
    expect(zoomedScale).toBe('0.5');
  });

  test('4. About modal displays dynamic 3.0.1 version and release date', async ({ page }) => {
    await page.click('#aboutAppBtn');
    const aboutModal = page.locator('#aboutModal');
    await expect(aboutModal).toBeVisible();
    await expect(page.locator('#aboutVersionValue')).toHaveText(VERSION.MIGRATION_VERSION);
    await expect(page.locator('#aboutVersionDateValue')).toHaveText(VERSION.RELEASE_DATE);
  });

  test('5. Pasting an image in Vocab Memory immediately focuses its vocabulary input', async ({
    page,
  }) => {
    const focused = await page.evaluate(async () => {
      // 1x1 valid PNG bytes
      const b64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], 'pasted-clip.png', { type: 'image/png' });

      const dt = new DataTransfer();
      dt.items.add(file);
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      document.dispatchEvent(pasteEvent);

      // Wait briefly for async FileReader + renderPairs
      const deadline = Date.now() + 2000;
      while (Date.now() < deadline) {
        const active = document.activeElement;
        if (
          active &&
          active.tagName === 'INPUT' &&
          active.type === 'text' &&
          active.closest('#pairsContainer')
        ) {
          return true;
        }
        await new Promise((r) => setTimeout(r, 25));
      }
      return false;
    });

    expect(focused).toBe(true);

    // Confirm typing immediately populates the focused vocabulary input
    await page.keyboard.type('apple');
    const firstInput = page.locator('#pairsContainer input[type="text"]').first();
    await expect(firstInput).toHaveValue('apple');
  });
});
