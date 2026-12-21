/* global Storage, Buffer */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../../../src/config/version.js';
import { BASELINE_VIEWPORT, FIXTURES_DIR } from './helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_HTML_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'dist',
  `Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`,
);
const DIST_URL = `file:///${DIST_HTML_PATH.replace(/\\/g, '/')}`;
const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test.use({ viewport: BASELINE_VIEWPORT });

async function openDist(page) {
  await page.goto(DIST_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
}

async function importJsonPayload(page, name, payloadObj) {
  const jsonText = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
  await page.locator('#loadLessonInput').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(jsonText, 'utf8'),
  });
  await page.waitForTimeout(400);
}

test.describe('CP12B Schema Versioning & Transactional Import Hardening', () => {
  test('E2E-TX-01: exports schemaVersion 1 with V2.6.6 compatibility keys and pictureDescription, then re-imports cleanly', async ({
    page,
  }) => {
    await openDist(page);

    const payload = {
      app: 'VocabSuite',
      pairs: [
        {
          id: 'p1',
          imgData: PNG_DATA_URL,
          vocab: 'Nebula',
          pictureDescription: 'Glowing purple nebula',
        },
        {
          id: 'p2',
          imgData: PNG_DATA_URL,
          vocab: 'Comet',
          pictureDescription: 'Icy bright comet',
        },
      ],
      scrambleExtraWords: ['galaxy'],
      scrambleDifficulty: 'hard',
    };

    await importJsonPayload(page, 'v266-with-desc.json', payload);
    await expect(page.locator('#pairCount')).toHaveText('Pairs 2');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#saveLessonBtn').click(),
    ]);
    const downloadPath = await download.path();
    const exported = JSON.parse(fs.readFileSync(downloadPath, 'utf8'));

    expect(exported.app).toBe('VocabSuite');
    expect(exported.schemaVersion).toBe(1);
    expect(exported.version).toBe(VERSION.MIGRATION_VERSION);
    expect(exported.pairs).toHaveLength(2);
    expect(exported.pairs[0].pictureDescription).toBe('Glowing purple nebula');
    expect(exported.pairs[1].pictureDescription).toBe('Icy bright comet');
    expect(exported.scrambleExtraWords).toEqual(['galaxy']);
    expect(exported.scrambleDifficulty).toBe('hard');

    // Clean reload + clear localStorage, then re-import exported V3 JSON
    await page.evaluate(() => {
      localStorage.clear();
    });
    await openDist(page);
    await importJsonPayload(page, 'exported-v3.json', exported);

    await expect(page.locator('#pairCount')).toHaveText('Pairs 2');

    // Verify Casino Review Belt retains pictureDescription alt text
    await page.locator('#startCasino').click();
    await page.locator('#reviewCards').click();
    await expect(page.locator('#casinoReviewOverlay')).toBeVisible();
    const alts = await page
      .locator('#casinoReviewTrack .review-card img')
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('alt')));
    expect(alts).toEqual(['Glowing purple nebula', 'Icy bright comet']);
    await page.keyboard.press('Escape');
    await page.locator('#exitCasino').click();

    // Verify Scramble starts with exported extra word + hard difficulty
    await page.locator('#startScramble').click();
    await expect(page.locator('#difficultyHint')).toHaveText('Hard scramble: fully randomized');
    await expect(page.locator('#countLabel')).toHaveText('1 / 3');
    await page.locator('#teacherBtn').click();
    await expect(page.locator('#wordList')).toContainText('galaxy');
    await expect(page.locator('input[name="difficulty"][value="hard"]')).toBeChecked();
  });

  test('E2E-TX-02: deterministically deduplicates duplicate legacy pair IDs so pairs and Synapse work independently', async ({
    page,
  }) => {
    await openDist(page);

    await importJsonPayload(page, 'legacy-dup-ids.json', {
      app: 'VocabSuite',
      pairs: [
        { id: 'dup1', imgData: PNG_DATA_URL, vocab: 'Cat' },
        { id: 'dup1', imgData: PNG_DATA_URL, vocab: 'Dog' },
      ],
    });

    await expect(page.locator('#pairCount')).toHaveText('Pairs 2');

    const pairIds = await page.evaluate(() => window._vocabApp.pairs.map((p) => p.id));
    expect(new Set(pairIds).size).toBe(2);

    const inputs = page.locator('#pairsContainer input[type="text"]');
    await inputs.nth(1).fill('Wolf');
    await expect(inputs.nth(0)).toHaveValue('Cat');

    // Synapse pairs both independently without ID collision
    await page.locator('#startMatching').click();
    const pics = page.locator('#matchingPictureField .syn-picture');
    const words = page.locator('#matchingWordField .syn-word');
    await expect(pics).toHaveCount(2);
    await expect(words).toHaveCount(2);

    for (let i = 0; i < 2; i++) {
      const word = words.nth(i);
      const pid = await word.getAttribute('data-pair-id');
      const pic = page.locator(`#matchingPictureField .syn-picture[data-pair-id="${pid}"]`);
      await word.click();
      await page.waitForTimeout(300);
      await pic.click();
      await expect(word).toHaveClass(/resolved/);
      await expect(pic).toHaveClass(/resolved/);
      await page.waitForTimeout(600);
    }
    await expect(page.locator('#matchingCompleteOverlay')).toBeVisible();
  });

  test('E2E-TX-03: rejects unsupported schemaVersion, invalid fields, and malformed fixtures without mutating active lesson or storage', async ({
    page,
  }) => {
    await openDist(page);

    // Pre-load small fixture (1 pair, 'Apple', difficulty 'easy')
    await page
      .locator('#loadLessonInput')
      .setInputFiles(path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json'));
    await expect(page.locator('#pairCount')).toHaveText('Pairs 1');

    const invalidCases = [
      {
        name: 'future-schema.json',
        body: {
          app: 'VocabSuite',
          schemaVersion: 2,
          pairs: [{ id: 'x1', imgData: PNG_DATA_URL, vocab: 'Future' }],
        },
      },
      {
        name: 'bad-extra-words.json',
        body: {
          app: 'VocabSuite',
          pairs: [{ id: 'x2', imgData: PNG_DATA_URL, vocab: 'BadExtra' }],
          scrambleExtraWords: [123],
        },
      },
      {
        name: 'bad-difficulty.json',
        body: {
          app: 'VocabSuite',
          pairs: [{ id: 'x3', imgData: PNG_DATA_URL, vocab: 'BadDiff' }],
          scrambleDifficulty: 'impossible',
        },
      },
      {
        name: 'bad-imgdata.json',
        body: {
          app: 'VocabSuite',
          pairs: [{ id: 'x4', imgData: 'javascript:alert(1)', vocab: 'Xss' }],
        },
      },
      {
        name: 'invalid-json.json',
        body: fs.readFileSync(
          path.join(FIXTURES_DIR, 'malformed-lessons/invalid-json.json'),
          'utf8',
        ),
      },
      {
        name: 'wrong-app-field.json',
        body: fs.readFileSync(
          path.join(FIXTURES_DIR, 'malformed-lessons/wrong-app-field.json'),
          'utf8',
        ),
      },
      {
        name: 'pairs-missing-imgdata.json',
        body: fs.readFileSync(
          path.join(FIXTURES_DIR, 'malformed-lessons/pairs-missing-imgdata.json'),
          'utf8',
        ),
      },
      {
        name: 'pairs-not-array.json',
        body: fs.readFileSync(
          path.join(FIXTURES_DIR, 'malformed-lessons/pairs-not-array.json'),
          'utf8',
        ),
      },
    ];

    for (const c of invalidCases) {
      await importJsonPayload(page, c.name, c.body);
      await expect(page.locator('#mainToast')).toContainText('Error loading lesson');
      await expect(page.locator('#pairCount')).toHaveText('Pairs 1');
      const stateAfter = await page.evaluate(() => ({
        vocab: window._vocabApp.pairs[0]?.vocab,
        extra: localStorage.getItem('scramble_extra_words_v3'),
        diff: localStorage.getItem('scramble_diff_v2'),
      }));
      expect(stateAfter.vocab).toBe('Apple');
      expect(stateAfter.extra).toBe('[]');
      expect(stateAfter.diff).toBe('easy');
    }
  });

  test('E2E-TX-04: simulates QuotaExceededError on second storage key and verifies atomic rollback of pairs, UI, and localStorage', async ({
    page,
  }) => {
    await openDist(page);

    await page
      .locator('#loadLessonInput')
      .setInputFiles(path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json'));
    await expect(page.locator('#pairCount')).toHaveText('Pairs 1');

    await page.evaluate(() => {
      const origSetItem = Storage.prototype.setItem;
      let shouldFailDiff = true;
      Storage.prototype.setItem = function patchedSetItem(key, value) {
        if (shouldFailDiff && key === 'scramble_diff_v2') {
          shouldFailDiff = false;
          throw new Error('QuotaExceededError');
        }
        return origSetItem.call(this, key, value);
      };
    });

    await page
      .locator('#loadLessonInput')
      .setInputFiles(path.join(FIXTURES_DIR, 'lesson-v2.6.6-special-characters.json'));

    await expect(page.locator('#mainToast')).toContainText('Error loading lesson');
    await expect(page.locator('#pairCount')).toHaveText('Pairs 1');

    const rolledBack = await page.evaluate(() => ({
      vocabs: window._vocabApp.pairs.map((p) => p.vocab),
      extra: localStorage.getItem('scramble_extra_words_v3'),
      diff: localStorage.getItem('scramble_diff_v2'),
    }));
    expect(rolledBack.vocabs).toEqual(['Apple']);
    expect(rolledBack.extra).toBe('[]');
    expect(rolledBack.diff).toBe('easy');
  });

  test('E2E-TX-05: Scramble reflects imported scrambleExtraWords and scrambleDifficulty immediately without page reload', async ({
    page,
  }) => {
    await openDist(page);

    await page
      .locator('#loadLessonInput')
      .setInputFiles(path.join(FIXTURES_DIR, 'lesson-v2.6.6-special-characters.json'));
    await expect(page.locator('#pairCount')).toHaveText('Pairs 2');

    await page.locator('#startScramble').click();
    await expect(page.locator('#difficultyHint')).toHaveText('Hard scramble: fully randomized');
    await expect(page.locator('#countLabel')).toHaveText('1 / 5');

    await page.locator('#teacherBtn').click();
    const wordText = await page.locator('#wordList').textContent();
    expect(wordText).toContain('¡Hola! ¿Cómo estás?');
    expect(wordText).toContain('こんにちは');
    expect(wordText).toContain('ñ');
    expect(wordText).toContain('ç');
    expect(wordText).toContain('ä');
    await expect(page.locator('input[name="difficulty"][value="hard"]')).toBeChecked();
  });
});
