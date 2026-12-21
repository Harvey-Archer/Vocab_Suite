/* global Buffer */
import { test, expect } from '@playwright/test';
import path from 'path';
import url from 'url';
import { VERSION } from '../../../src/config/version.js';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test.describe('CP12C Idle Rendering Pause & Capacity Hardening', () => {
  const fileUrl = url.pathToFileURL(
    path.resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`),
  ).href;
  const smallLessonPath = path.resolve('baseline/fixtures/lesson-v2.6.6-small.json');

  async function installRafAudit(page) {
    await page.addInitScript(() => {
      const origRaf = window.requestAnimationFrame.bind(window);
      window.__rafAudit = {
        scheduled: 0,
        executed: 0,
        reset() {
          this.scheduled = 0;
          this.executed = 0;
        },
      };
      window.requestAnimationFrame = (cb) => {
        window.__rafAudit.scheduled += 1;
        return origRaf((ts) => {
          window.__rafAudit.executed += 1;
          return cb(ts);
        });
      };
    });
  }

  async function expectZeroIdleRaf(page, settleMs = 100, windowMs = 1000) {
    if (settleMs > 0) {
      await page.waitForTimeout(settleMs);
    }
    await page.evaluate(() => window.__rafAudit.reset());
    await page.waitForTimeout(windowMs);
    const counts = await page.evaluate(() => ({
      scheduled: window.__rafAudit.scheduled,
      executed: window.__rafAudit.executed,
    }));
    expect(counts).toEqual({ scheduled: 0, executed: 0 });
  }

  async function waitForFxDrain(page, maxWaitMs = 7000) {
    const deadline = Date.now() + maxWaitMs;
    await page.waitForTimeout(2600);
    while (Date.now() < deadline) {
      await page.evaluate(() => window.__rafAudit.reset());
      await page.waitForTimeout(250);
      const counts = await page.evaluate(() => ({
        scheduled: window.__rafAudit.scheduled,
        executed: window.__rafAudit.executed,
      }));
      if (counts.scheduled === 0 && counts.executed === 0) {
        return;
      }
    }
    throw new Error(`Teams FX RAF loop did not drain within ${maxWaitMs}ms`);
  }

  test('Idle RAF audit: 0 frames scheduled on cold startup and after returning from Teams Starboard', async ({
    page,
  }) => {
    await installRafAudit(page);
    await page.goto(fileUrl);

    // 1. Cold startup on Memory setup schedules 0 background RAF callbacks
    await expectZeroIdleRaf(page, 200, 1000);

    // 2. Switch to Teams, award a star, then wait for particle/star effects to drain
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#teamsApp')).toBeVisible();
    await page.locator('[data-score-action="give"]').first().click();
    await waitForFxDrain(page, 7000);
    await expectZeroIdleRaf(page, 0, 1000);

    // 3. Award a star and immediately switch back to Memory mid-animation -> cancels immediately
    await page.locator('[data-score-action="give"]').first().click();
    await page.click('.switcher-btn[data-target="memoryApp"]');
    await expect(page.locator('#memoryApp')).toBeVisible();
    await expectZeroIdleRaf(page, 100, 1000);

    const canvasCleared = await page.evaluate(() => {
      const c = document.getElementById('scoreFxCanvas');
      if (!c || c.width === 0 || c.height === 0) return true;
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, Math.min(c.width, 64), Math.min(c.height, 64)).data;
      return Array.from(data).every((v) => v === 0);
    });
    expect(canvasCleared).toBe(true);
  });

  test('Idle RAF audit: 0 frames after exiting Synapse, Memory mid-celebrate, Casino mid-celebrate, and Scramble Auto Play', async ({
    page,
  }) => {
    await installRafAudit(page);
    await page.goto(fileUrl);
    await page.setInputFiles('#loadLessonInput', smallLessonPath);
    await expect(page.locator('#pairCount')).toHaveText('Pairs 1');

    // Synapse entry & exit
    await page.click('#startMatching');
    await expect(page.locator('#matchingBoard')).toBeVisible();
    await page.waitForTimeout(250);
    await page.click('#exitMatching');
    await expect(page.locator('#matchingBoard')).toBeHidden();
    await expectZeroIdleRaf(page, 100, 1000);

    // Memory match triggers celebrate(), immediate exit cancels confetti RAF
    await page.click('#startGame');
    await expect(page.locator('#memoryBoard')).toBeVisible();
    const cards = page.locator('#gameGrid .m-card');
    await expect(cards).toHaveCount(2);
    await cards.nth(0).click();
    await cards.nth(1).click();
    await expect(page.locator('#confetti')).toHaveCSS('display', 'block');
    await page.click('#exitMemory');
    await expect(page.locator('#memoryBoard')).toBeHidden();
    await expect(page.locator('#confetti')).toHaveCSS('display', 'none');
    await expectZeroIdleRaf(page, 100, 1000);

    // Casino reveal triggers celebrate(), immediate exit cancels confetti RAF
    await page.click('#startCasino');
    await expect(page.locator('#casinoBoard')).toBeVisible();
    const casinoCard = page.locator('#casinoBoard .c-card').first();
    await expect(casinoCard).toBeVisible();
    await casinoCard.click();
    await casinoCard.click();
    await casinoCard.click();
    await expect(page.locator('#confetti')).toHaveCSS('display', 'block');
    await page.click('#exitCasino');
    await expect(page.locator('#casinoBoard')).toBeHidden();
    await expect(page.locator('#confetti')).toHaveCSS('display', 'none');
    await expectZeroIdleRaf(page, 100, 1000);

    // Scramble Auto Play started then exited: 0 idle RAF and 0 active auto-advance ticks
    await page.click('#startScramble');
    await expect(page.locator('#scrambleApp')).toBeVisible();
    await page.click('#autoBtn');
    const countBeforeExit = await page.locator('#countLabel').textContent();
    await page.click('#exitScramble');
    await expect(page.locator('#scrambleApp')).toBeHidden();
    await expectZeroIdleRaf(page, 100, 1000);
    await page.waitForTimeout(3800);
    await page.click('#startScramble');
    await expect(page.locator('#countLabel')).toHaveText(countBeforeExit);
    await page.click('#exitScramble');
  });

  test('Capacity enforcement: caps 55-pair lesson import at 50 pairs and rejects uploads beyond 50', async ({
    page,
  }) => {
    await page.goto(fileUrl);

    const fiftyFiveLesson = {
      app: 'VocabSuite',
      schemaVersion: 1,
      version: '2.6.6-synapse-path-horizontal-fix',
      pairs: Array.from({ length: 55 }, (_, i) => ({
        id: `cap_${i + 1}`,
        imgData: TINY_PNG,
        vocab: `Word ${i + 1}`,
      })),
    };

    await page.setInputFiles('#loadLessonInput', {
      name: 'lesson-55-pairs.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fiftyFiveLesson), 'utf8'),
    });

    await expect(page.locator('#pairsContainer .pair')).toHaveCount(50);
    await expect(page.locator('#pairCount')).toHaveText('Pairs 50');
    await expect(page.locator('#mainToast')).toContainText('capped at 50 pairs');

    // Attempt uploading another image when already at 50 pairs
    const tinyPngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await page.setInputFiles('#fileInput', {
      name: 'extra-51st.png',
      mimeType: 'image/png',
      buffer: tinyPngBytes,
    });

    await expect(page.locator('#pairsContainer .pair')).toHaveCount(50);
    await expect(page.locator('#mainToast')).toContainText('Maximum 50 pairs allowed');
  });
});
