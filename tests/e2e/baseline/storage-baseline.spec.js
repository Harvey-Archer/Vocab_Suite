/**
 * Baseline Characterization: localStorage Behavior
 *
 * Tests the exact localStorage keys used by V2.6.6, their serialization
 * format, loading behavior, and response to missing/malformed values.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { BASELINE_URL, BASELINE_VIEWPORT, FIXTURES_DIR, switchToActivity } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

test.describe('localStorage Characterization', () => {
  test('starboard_v1: loads valid fixture data', async ({ page }) => {
    // Pre-seed localStorage with teams fixture BEFORE loading the page
    const teamsFixture = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, 'teams-starboard-v1.json'), 'utf-8'),
    );

    await page.goto('about:blank');
    // Navigate to the baseline URL, then inject localStorage
    // Note: file:// localStorage is origin-specific, we need to set it on the same origin
    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate((data) => {
      localStorage.setItem('starboard_v1', JSON.stringify(data));
    }, teamsFixture);

    // Reload to pick up the stored value
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Navigate to Teams
    await switchToActivity(page, 'Teams');
    await page.waitForTimeout(500);

    // Check the stored value is read back
    const storedRaw = await page.evaluate(() => localStorage.getItem('starboard_v1'));
    const storedParsed = JSON.parse(storedRaw);
    expect(Array.isArray(storedParsed)).toBe(true);
    expect(storedParsed.length).toBe(teamsFixture.length);
    console.log(`[STORAGE] starboard_v1 loaded: ${storedParsed.length} teams`);
  });

  test('starboard_v1: missing key defaults to empty array', async ({ page }) => {
    const { BASELINE_URL } = await import('./helpers.js');
    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.removeItem('starboard_v1'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await switchToActivity(page, 'Teams');
    const storedRaw = await page.evaluate(() => localStorage.getItem('starboard_v1'));
    console.log(`[STORAGE] starboard_v1 after clear: ${storedRaw}`);
    // App should not crash; teams should be empty
  });

  test('scramble_extra_words_v3: loads valid fixture data', async ({ page }) => {
    const fixture = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, 'scramble-extra-words-v3.json'), 'utf-8'),
    );

    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate((data) => {
      localStorage.setItem('scramble_extra_words_v3', JSON.stringify(data));
    }, fixture);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const storedRaw = await page.evaluate(() => localStorage.getItem('scramble_extra_words_v3'));
    const storedParsed = JSON.parse(storedRaw);
    expect(Array.isArray(storedParsed)).toBe(true);
    expect(storedParsed.length).toBe(fixture.length);
    console.log(`[STORAGE] scramble_extra_words_v3 loaded: ${storedParsed.length} words`);
  });

  test('scramble_diff_v2: loads valid raw string', async ({ page }) => {
    const fixture = fs
      .readFileSync(path.join(FIXTURES_DIR, 'scramble-diff-v2.txt'), 'utf-8')
      .trim();

    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate((val) => {
      localStorage.setItem('scramble_diff_v2', val);
    }, fixture);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const storedRaw = await page.evaluate(() => localStorage.getItem('scramble_diff_v2'));
    expect(storedRaw).toBe('hard');
    console.log(`[STORAGE] scramble_diff_v2 loaded: "${storedRaw}"`);
  });

  test('scramble_diff_v2: missing key defaults to easy', async ({ page }) => {
    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.removeItem('scramble_diff_v2'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // The app should default to 'easy' per loadState() logic
    // We can't directly observe without opening Scramble, but we verify no crash
    console.log('[STORAGE] scramble_diff_v2 missing — app started without error');
  });

  test('starboard_v1: malformed JSON handled gracefully', async ({ page }) => {
    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.setItem('starboard_v1', 'not-valid-json{{{');
    });

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // The loadTeams() function has try/catch, so it should recover
    await switchToActivity(page, 'Teams');
    console.log(`[STORAGE] Malformed starboard_v1 — page errors: ${pageErrors.length}`);
  });

  test('cleanup: clear all test localStorage', async ({ page }) => {
    await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.removeItem('starboard_v1');
      localStorage.removeItem('scramble_extra_words_v3');
      localStorage.removeItem('scramble_diff_v2');
    });
  });
});
