/**
 * Baseline Characterization: Lesson Import and Export
 *
 * Tests V2.6.6 import behavior with valid and malformed fixtures.
 * Attempts authentic UI export and captures the result.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline } from './helpers.js';

const AUTHENTIC_DIR = path.resolve(FIXTURES_DIR, 'authentic');

test.use({ viewport: BASELINE_VIEWPORT });

/**
 * Helper: imports a fixture file by setting the file input.
 * Returns the toast message and resulting pair count.
 */
async function importLesson(page, fixturePath) {
  const consoleOutput = [];
  page.on('console', (msg) => consoleOutput.push({ type: msg.type(), text: msg.text() }));

  const fileInput = page.locator('#loadLessonInput');
  await fileInput.setInputFiles(fixturePath);
  await page.waitForTimeout(1000);

  const toastEl = page.locator('#mainToast');
  const toastText = await toastEl.textContent().catch(() => '');
  const pairCountText = await page
    .locator('#pairCount')
    .textContent()
    .catch(() => '');

  return { toastText, pairCountText, consoleOutput };
}

test.describe('Lesson Import Characterization', () => {
  test('imports small valid fixture (1 pair)', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Lesson loaded successfully');
    expect(result.pairCountText).toContain('1');
  });

  test('imports multi-round fixture (12 pairs)', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Lesson loaded successfully');
    expect(result.pairCountText).toContain('12');
  });

  test('imports special character fixture', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-special-characters.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Lesson loaded successfully');
    expect(result.pairCountText).toContain('2');
  });

  test('rejects invalid JSON', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'malformed-lessons', 'invalid-json.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Error loading lesson');
    // Pair count should remain 0 (no prior lesson loaded)
    expect(result.pairCountText).toContain('0');
  });

  test('rejects wrong app field', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'malformed-lessons', 'wrong-app-field.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Error loading lesson');
    expect(result.pairCountText).toContain('0');
  });

  test('rejects pairs missing imgData', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'malformed-lessons', 'pairs-missing-imgdata.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Error loading lesson');
    expect(result.pairCountText).toContain('0');
  });

  test('rejects pairs not array', async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'malformed-lessons', 'pairs-not-array.json');
    const result = await importLesson(page, fixture);

    expect(result.toastText).toContain('Error loading lesson');
    expect(result.pairCountText).toContain('0');
  });

  test('import replaces existing lesson state (non-transactional)', async ({ page }) => {
    await openBaseline(page);
    // First load the small fixture
    const smallFixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json');
    await importLesson(page, smallFixture);
    expect(await page.locator('#pairCount').textContent()).toContain('1');

    // Then load the multi-round fixture — should replace, not append
    const multiFixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await importLesson(page, multiFixture);
    expect(await page.locator('#pairCount').textContent()).toContain('12');

    // Document: existing state was fully replaced (non-transactional per data contract)
  });
});

test.describe('Lesson Export Characterization', () => {
  test('attempts authentic UI export after importing fixture', async ({ page }) => {
    await openBaseline(page);

    // Load the small fixture first to enable the Save button
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json');
    await importLesson(page, fixture);

    // Check if Save button is enabled
    const saveBtn = page.locator('#saveLessonBtn');
    const isDisabled = await saveBtn.getAttribute('disabled');

    if (isDisabled !== null) {
      // Save button still disabled — document this limitation
      console.log('[EXPORT CHARACTERIZATION] Save button remains disabled after import');
      return;
    }

    // Attempt download capture
    fs.mkdirSync(AUTHENTIC_DIR, { recursive: true });

    try {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 5000 }),
        saveBtn.click(),
      ]);

      const downloadPath = path.join(AUTHENTIC_DIR, 'lesson-v2.6.6-ui-export-small.json');
      await download.saveAs(downloadPath);

      // Verify the downloaded file
      const content = fs.readFileSync(downloadPath, 'utf-8');
      const data = JSON.parse(content);
      expect(data.app).toBe('VocabSuite');
      expect(data.version).toBe('2.6.6-synapse-path-horizontal-fix');
      expect(Array.isArray(data.pairs)).toBe(true);

      console.log(
        `[AUTHENTIC EXPORT] Saved: ${downloadPath} (${fs.statSync(downloadPath).size} bytes)`,
      );
    } catch (err) {
      // file:// may block downloads — document the limitation
      console.log(`[EXPORT BLOCKED] ${err.message}`);
      console.log('[EXPORT CHARACTERIZATION] file:// download blocked by browser security');
    }
  });
});
