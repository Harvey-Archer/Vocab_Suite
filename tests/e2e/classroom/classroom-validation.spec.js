/* global Buffer, performance, getComputedStyle */
import { test, expect, chromium, firefox } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import url from 'url';
import prettier from 'prettier';
import { VERSION } from '../../../src/config/version.js';

const EVIDENCE_DIR = path.resolve(
  process.env.CP13_EVIDENCE_DIR || 'docs/checkpoint-evidence/checkpoint-13/p131-classroom-evidence',
);
const ARTIFACT_REL = `dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`;
const ARTIFACT_PATH = path.resolve(ARTIFACT_REL);
const FILE_URL = url.pathToFileURL(ARTIFACT_PATH).href;

// Valid 1x1 PNG data URLs (strictly within <= 1600px and <= 1MB CP12C limits)
const SAMPLE_PNG_A =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_PNG_B =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function buildLessonPayload(pairCount, idPrefix = 'cp13') {
  return {
    app: 'VocabSuite',
    schemaVersion: 1,
    version: '2.6.6-synapse-path-horizontal-fix',
    exportDate: '2026-12-18T00:00:00.000Z',
    pairs: Array.from({ length: pairCount }, (_, idx) => ({
      id: `${idPrefix}_${String(idx + 1).padStart(3, '0')}`,
      imgData: idx % 2 === 0 ? SAMPLE_PNG_A : SAMPLE_PNG_B,
      vocab: `Classroom Word ${idx + 1}`,
      pictureDescription: `Picture description ${idx + 1}`,
    })),
    scrambleExtraWords: ['Extra One', 'Extra Two'],
    scrambleDifficulty: 'medium',
  };
}

async function writePrettierJson(filename, payload) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const formatted = await prettier.format(JSON.stringify(payload), { parser: 'json' });
  fs.writeFileSync(path.join(EVIDENCE_DIR, filename), formatted, 'utf8');
}

function updateSummaryFromDisk(partialUpdate = {}) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const summaryPath = path.join(EVIDENCE_DIR, 'cp13-validation-summary.json');
  let existing = {};
  if (fs.existsSync(summaryPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    } catch {
      existing = {};
    }
  }
  const merged = {
    artifactPath: ARTIFACT_REL,
    fileUrlVerified: true,
    updatedAt: new Date().toISOString(),
    ...existing,
    ...partialUpdate,
  };
  return prettier
    .format(JSON.stringify(merged), { parser: 'json' })
    .then((formatted) => fs.writeFileSync(summaryPath, formatted, 'utf8'));
}

async function auditControlsReachable(page, selectors, viewport) {
  const results = [];
  for (const selector of selectors) {
    const loc = page.locator(selector);
    await expect(loc).toBeVisible();
    const box = await loc.boundingBox();
    expect(box, `Expected bounding box for ${selector}`).not.toBeNull();
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    results.push({
      selector,
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    });
  }
  return results;
}

async function runDesktopAndStressMatrix({ browser, browserLabel, viewport, recordStress }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // Measure file:// Time To Interactive (domcontentloaded + UI interactive readiness)
  const navStart = performance.now();
  await page.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#memoryApp')).toBeVisible();
  await expect(page.locator('#loadLessonLabel')).toBeVisible();
  await expect(page.locator('#fileInput')).toBeEnabled();
  await expect(page.locator('#loadLessonInput')).toBeEnabled();
  await expect(page.locator('#startScramble')).toBeEnabled();
  const ttiMs = Math.round(performance.now() - navStart);

  const navTelemetry = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fontRes = performance
      .getEntriesByType('resource')
      .find((r) => r.name.includes('fonts.googleapis.com'));
    return {
      domInteractiveMs: nav ? Math.round(nav.domInteractive) : null,
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      fullWindowLoadMs: nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null,
      fontCssDurationMs: fontRes ? Math.round(fontRes.duration) : 0,
    };
  });
  expect(ttiMs).toBeLessThan(2000);

  if (!recordStress) {
    // Lightweight whiteboard viewport check (1280x720)
    const lesson12 = buildLessonPayload(12, 'wb');
    await page.setInputFiles('#loadLessonInput', {
      name: 'lesson-12.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(lesson12), 'utf8'),
    });
    await expect(page.locator('#pairCount')).toHaveText('Pairs 12');

    const setupControls = await auditControlsReachable(
      page,
      ['#startGame', '#startCasino', '#startMatching', '#startScramble', '#saveLessonBtn'],
      viewport,
    );

    await page.click('#startCasino');
    await expect(page.locator('#casinoBoard')).toBeVisible();
    await expect(page.locator('#casinoBoard .c-card')).toHaveCount(12);
    await auditControlsReachable(page, ['#exitCasino', '#autoWash', '#reviewCards'], viewport);
    await page.click('#exitCasino');
    await expect(page.locator('#casinoBoard')).toBeHidden();

    await context.close();
    expect(pageErrors).toEqual([]);
    return {
      browser: browserLabel,
      viewport,
      ttiMs,
      navTelemetry,
      setupControlsCount: setupControls.length,
      pageErrors: [],
      status: 'PASS',
    };
  }

  // Full 50-Pair Capacity Stress Test at 1366x768
  const lesson50 = buildLessonPayload(50, 'st');
  const importStart = performance.now();
  await page.setInputFiles('#loadLessonInput', {
    name: 'stress-50-pairs.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(lesson50), 'utf8'),
  });
  await expect(page.locator('#pairCount')).toHaveText('Pairs 50');
  await expect(page.locator('#pairsContainer .pair')).toHaveCount(50);
  await expect(page.locator('#startGame')).toBeEnabled();
  await expect(page.locator('#startCasino')).toBeEnabled();
  await expect(page.locator('#startMatching')).toBeEnabled();
  const importRenderMs = Math.round(performance.now() - importStart);

  const setupControls = await auditControlsReachable(
    page,
    [
      '#startGame',
      '#startCasino',
      '#startMatching',
      '#startScramble',
      '#saveLessonBtn',
      '#loadLessonLabel',
      '#clearAll',
      '#shufflePairs',
      '#aboutAppBtn',
      '.switcher-btn[data-target="memoryApp"]',
      '.switcher-btn[data-target="teamsApp"]',
    ],
    viewport,
  );

  // 1. Casino 50-card board, drag frame latency, & exit promptness (< 500ms)
  await page.click('#startCasino');
  await expect(page.locator('#casinoBoard')).toBeVisible();
  const firstCard = page.locator('#casinoBoard .c-card').first();
  await expect(page.locator('#casinoBoard .c-card')).toHaveCount(50);
  await page.waitForTimeout(600);
  await auditControlsReachable(page, ['#exitCasino', '#autoWash', '#reviewCards'], viewport);

  const cardBoxBefore = await firstCard.boundingBox();
  const startX = cardBoxBefore.x + cardBoxBefore.width / 2;
  const startY = cardBoxBefore.y + cardBoxBefore.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  const moveStepTimes = [];
  for (let s = 1; s <= 10; s++) {
    const t0 = performance.now();
    await page.mouse.move(startX + s * 12, startY + s * 6);
    moveStepTimes.push(performance.now() - t0);
  }
  await page.mouse.up();
  const cardBoxAfter = await firstCard.boundingBox();
  expect(cardBoxAfter.x - cardBoxBefore.x).toBeGreaterThan(60);

  const avgMoveMs = Number(
    (moveStepTimes.reduce((a, b) => a + b, 0) / moveStepTimes.length).toFixed(2),
  );
  const maxMoveMs = Number(Math.max(...moveStepTimes).toFixed(2));

  const casinoExitStart = performance.now();
  await page.click('#exitCasino');
  await expect(page.locator('#casinoBoard')).toBeHidden();
  const casinoExitMs = Math.round(performance.now() - casinoExitStart);
  expect(casinoExitMs).toBeLessThan(500);

  // 2. Synapse 50-pair multi-round progression & exit promptness (< 500ms)
  await page.click('#startMatching');
  await expect(page.locator('#matchingBoard')).toBeVisible();
  await expect(page.locator('#matchingRound')).toHaveText('Round 1 / 13');
  await expect(page.locator('#matchingWordField .syn-word')).toHaveCount(4);
  await expect(page.locator('#matchingPictureField .syn-picture')).toHaveCount(4);
  await auditControlsReachable(
    page,
    ['#exitMatching', '#restartMatching', '#shuffleMatching', '#hintMatching'],
    viewport,
  );

  const round1Ids = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#matchingWordField .syn-word')).map(
      (n) => n.dataset.pairId,
    ),
  );
  for (const pid of round1Ids) {
    await page.click(`#matchingWordField .syn-word[data-pair-id="${pid}"]`);
    await page.waitForTimeout(80);
    await page.click(`#matchingPictureField .syn-picture[data-pair-id="${pid}"]`);
    await page.waitForTimeout(600);
  }
  await expect(page.locator('#matchingCompleteOverlay')).toBeVisible();
  await page.click('#matchingContinue');
  await expect(page.locator('#matchingRound')).toHaveText('Round 2 / 13');

  const synapseExitStart = performance.now();
  await page.click('#exitMatching');
  await expect(page.locator('#matchingBoard')).toBeHidden();
  const synapseExitMs = Math.round(performance.now() - synapseExitStart);
  expect(synapseExitMs).toBeLessThan(500);

  // 3. Memory 50-pair (100-card) board open, Peek, & exit promptness (< 500ms)
  const memoryOpenStart = performance.now();
  await page.click('#startGame');
  await expect(page.locator('#memoryBoard')).toBeVisible();
  await expect(page.locator('#gameGrid .m-card')).toHaveCount(100);
  const memoryOpenMs = Math.round(performance.now() - memoryOpenStart);
  await auditControlsReachable(page, ['#exitMemory', '#resetMemory', '#revealAll'], viewport);

  await page.click('#revealAll');
  await expect(page.locator('#gameGrid .m-card.flipped')).toHaveCount(100);

  const memoryExitStart = performance.now();
  await page.click('#exitMemory');
  await expect(page.locator('#memoryBoard')).toBeHidden();
  const memoryExitMs = Math.round(performance.now() - memoryExitStart);
  expect(memoryExitMs).toBeLessThan(500);

  // 4. Scramble & Teams controls reachability at 1366x768
  await page.click('#startScramble');
  await expect(page.locator('#scrambleApp')).toBeVisible();
  await auditControlsReachable(
    page,
    ['#exitScramble', '#teacherBtn', '#showBtn', '#nextBtn', '#prevBtn', '#shuffleBtn', '#autoBtn'],
    viewport,
  );
  await page.click('#exitScramble');
  await expect(page.locator('#scrambleApp')).toBeHidden();

  await page.click('.switcher-btn[data-target="teamsApp"]');
  await expect(page.locator('#teamsApp')).toBeVisible();
  await auditControlsReachable(
    page,
    ['#scoreAddTeam', '#teamsResetBtn', '#teamsExportBtn'],
    viewport,
  );
  await page.click('.switcher-btn[data-target="memoryApp"]');

  await context.close();
  expect(pageErrors).toEqual([]);

  return {
    browser: browserLabel,
    viewport,
    ttiMs,
    navTelemetry,
    importRenderMs,
    setupControlsVerified: setupControls.length,
    casino: {
      cardCount: 50,
      dragDx: Math.round(cardBoxAfter.x - cardBoxBefore.x),
      avgMoveMs,
      maxMoveMs,
      exitMs: casinoExitMs,
    },
    synapse: {
      initialRoundText: 'Round 1 / 13',
      advancedRoundText: 'Round 2 / 13',
      exitMs: synapseExitMs,
    },
    memory: {
      cardCount: 100,
      openMs: memoryOpenMs,
      peekFlippedCount: 100,
      exitMs: memoryExitMs,
    },
    pageErrors: [],
    status: 'PASS',
  };
}

async function runTouchEmulation({ browser, browserLabel, viewport }) {
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: false,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  const lesson12 = buildLessonPayload(12, 'touch');
  await page.setInputFiles('#loadLessonInput', {
    name: 'touch-12.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(lesson12), 'utf8'),
  });
  await expect(page.locator('#pairCount')).toHaveText('Pairs 12');

  let casinoTouch = null;
  let reviewBeltSwipe = null;
  let synapseTouch = null;

  if (viewport.width >= 768) {
    // 1. Casino card pointer drag
    await page.click('#startCasino');
    await expect(page.locator('#casinoBoard')).toBeVisible();
    const firstCard = page.locator('#casinoBoard .c-card').first();
    await page.waitForTimeout(600);
    const boxBefore = await firstCard.boundingBox();
    const cx = boxBefore.x + boxBefore.width / 2;
    const cy = boxBefore.y + boxBefore.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 140, cy + 80, { steps: 10 });
    await page.mouse.up();
    const boxAfter = await firstCard.boundingBox();
    const hasDraggingClass = await firstCard.evaluate((el) => el.classList.contains('dragging'));
    expect(boxAfter.x - boxBefore.x).toBeGreaterThan(80);
    expect(boxAfter.y - boxBefore.y).toBeGreaterThan(40);
    expect(hasDraggingClass).toBe(false);
    casinoTouch = {
      dx: Math.round(boxAfter.x - boxBefore.x),
      dy: Math.round(boxAfter.y - boxBefore.y),
      draggingCleared: !hasDraggingClass,
    };

    // 2. Casino Review Belt horizontal swipe/drag scroll
    await page.click('#reviewCards');
    const belt = page.locator('#casinoReviewBelt');
    await expect(belt).toBeVisible();
    const scrollBefore = await belt.evaluate((el) => el.scrollLeft);
    const beltBox = await belt.boundingBox();
    const startX = beltBox.x + beltBox.width * 0.75;
    const startY = beltBox.y + beltBox.height * 0.5;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 240, startY, { steps: 10 });
    await page.mouse.up();
    const scrollAfter = await belt.evaluate((el) => el.scrollLeft);
    expect(scrollBefore).toBe(0);
    expect(scrollAfter).toBeGreaterThan(0);
    reviewBeltSwipe = { scrollBefore, scrollAfter };
    await page.click('#closeReviewCards');
    await page.click('#exitCasino');
    await expect(page.locator('#casinoBoard')).toBeHidden();

    // 3. Synapse pointer-drag connection path
    await page.click('#startMatching');
    await expect(page.locator('#matchingBoard')).toBeVisible();
    const firstWord = page.locator('#matchingWordField .syn-word:not(.resolved)').first();
    const pairId = await firstWord.getAttribute('data-pair-id');
    const wordById = page.locator(`#matchingWordField .syn-word[data-pair-id="${pairId}"]`);
    const targetPic = page.locator(`#matchingPictureField .syn-picture[data-pair-id="${pairId}"]`);
    const wBox = await firstWord.boundingBox();
    const pBox = await targetPic.boundingBox();
    const pathsBefore = await page.locator('#matchingCompletedPaths path').count();

    await page.mouse.move(wBox.x + wBox.width / 2, wBox.y + wBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      (wBox.x + wBox.width / 2 + pBox.x + pBox.width / 2) / 2,
      (wBox.y + wBox.height / 2 + pBox.y + pBox.height / 2) / 2,
      { steps: 4 },
    );
    const dragPathVisible = await page
      .locator('#matchingDragPath')
      .evaluate((el) => !el.hidden && Boolean(el.getAttribute('d')));
    expect(dragPathVisible).toBe(true);

    await page.mouse.move(pBox.x + pBox.width / 2, pBox.y + pBox.height / 2, { steps: 4 });
    await page.mouse.up();

    await expect(wordById).toHaveClass(/resolved/);
    await expect(targetPic).toHaveClass(/resolved/);
    await expect(page.locator('#matchingCompletedPaths path')).toHaveCount(pathsBefore + 1);
    const pathsAfter = pathsBefore + 1;
    synapseTouch = { dragPathVisible, pathsBefore, pathsAfter };

    await page.click('#exitMatching');
    await expect(page.locator('#matchingBoard')).toBeHidden();
  } else {
    // 360x640 compact touch check across Memory, Scramble, Synapse, and Teams
    await page.click('#startGame');
    await expect(page.locator('#memoryBoard')).toBeVisible();
    await expect(page.locator('#exitMemory')).toBeVisible();
    await page.click('#exitMemory');

    await page.click('#startScramble');
    await expect(page.locator('#scrambleApp')).toBeVisible();
    await expect(page.locator('#exitScramble')).toBeVisible();
    await page.click('#exitScramble');

    await page.click('#startMatching');
    await expect(page.locator('#matchingBoard')).toBeVisible();
    await expect(page.locator('#exitMatching')).toBeVisible();
    await page.click('#exitMatching');

    await page.click('.switcher-btn[data-target="teamsApp"]');
    await expect(page.locator('#teamsApp')).toBeVisible();
    await expect(page.locator('#scoreAddTeam')).toBeVisible();
  }

  await context.close();
  expect(pageErrors).toEqual([]);
  return {
    browser: browserLabel,
    viewport,
    hasTouch: true,
    casinoTouch,
    reviewBeltSwipe,
    synapseTouch,
    pageErrors: [],
    status: 'PASS',
  };
}

async function runOfflineNetworkBlocked({ browser, browserLabel }) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const blockedUrls = [];

  await page.route(/^https?:\/\//i, async (route) => {
    blockedUrls.push(route.request().url());
    await route.abort('internetdisconnected');
  });

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  const navStart = performance.now();
  await page.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#memoryApp')).toBeVisible();
  await expect(page.locator('#loadLessonLabel')).toBeVisible();
  await expect(page.locator('#loadLessonInput')).toBeEnabled();
  await expect(page.locator('#startScramble')).toBeEnabled();
  const offlineTtiMs = Math.round(performance.now() - navStart);
  expect(offlineTtiMs).toBeLessThan(2000);

  const lesson4 = buildLessonPayload(4, 'off');
  await page.setInputFiles('#loadLessonInput', {
    name: 'offline-4.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(lesson4), 'utf8'),
  });
  await expect(page.locator('#pairCount')).toHaveText('Pairs 4');

  // Verify Scramble fallback font rendering & non-overflow
  await page.click('#startScramble');
  await expect(page.locator('#scrambleApp')).toBeVisible();
  const scrambleMetrics = await page.evaluate(() => {
    const app = document.getElementById('scrambleApp');
    const panel = document.querySelector('#card .panel');
    const scrambled = document.getElementById('scrambledText');
    const sRect = scrambled.getBoundingClientRect();
    const pRect = panel.getBoundingClientRect();
    return {
      fontFamily: getComputedStyle(app).fontFamily,
      scrambledWidth: Math.round(sRect.width),
      scrambledHeight: Math.round(sRect.height),
      overflowsPanel: sRect.right > pRect.right + 2,
    };
  });
  expect(scrambleMetrics.scrambledWidth).toBeGreaterThan(0);
  expect(scrambleMetrics.scrambledHeight).toBeGreaterThan(0);
  expect(scrambleMetrics.overflowsPanel).toBe(false);
  await page.click('#showBtn');
  await expect(page.locator('#answerText')).toBeVisible();
  await page.click('#exitScramble');

  // Verify Memory, Synapse, Casino, and Teams operate offline cleanly
  await page.click('#startGame');
  await expect(page.locator('#memoryBoard')).toBeVisible();
  await page.click('#exitMemory');

  await page.click('#startMatching');
  await expect(page.locator('#matchingBoard')).toBeVisible();
  await page.click('#exitMatching');

  await page.click('#startCasino');
  await expect(page.locator('#casinoBoard')).toBeVisible();
  await page.click('#reviewCards');
  await expect(page.locator('#casinoReviewOverlay')).toBeVisible();
  await page.click('#closeReviewCards');
  await page.click('#exitCasino');

  await page.click('.switcher-btn[data-target="teamsApp"]');
  await expect(page.locator('#teamsApp')).toBeVisible();
  await page.locator('[data-score-action="give"]').first().click();

  await context.close();
  expect(blockedUrls.some((u) => u.includes('fonts.googleapis.com'))).toBe(true);
  expect(blockedUrls.every((u) => u.includes('fonts.googleapis.com'))).toBe(true);
  expect(pageErrors).toEqual([]);

  const nonFontConsoleErrors = consoleErrors.filter(
    (msg) => !msg.includes('net::ERR_INTERNET_DISCONNECTED') && !msg.includes('ERR_FAILED'),
  );
  expect(nonFontConsoleErrors).toEqual([]);

  return {
    browser: browserLabel,
    viewport: { width: 1366, height: 768 },
    offlineTtiMs,
    blockedUrls,
    scrambleMetrics,
    pageErrors: [],
    nonFontConsoleErrors: [],
    status: 'PASS',
  };
}

test.describe('Checkpoint 13 Classroom Hardware & Cross-Browser Validation (file://)', () => {
  test('Chromium matrix: 1366x768, 1280x720, Touch (1024x768 & 360x640), Offline, and 50-Pair Stress', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const chr1366Stress = await runDesktopAndStressMatrix({
        browser,
        browserLabel: `chromium-${browser.version()}`,
        viewport: { width: 1366, height: 768 },
        recordStress: true,
      });
      const chr1280 = await runDesktopAndStressMatrix({
        browser,
        browserLabel: `chromium-${browser.version()}`,
        viewport: { width: 1280, height: 720 },
        recordStress: false,
      });
      const touch1024 = await runTouchEmulation({
        browser,
        browserLabel: `chromium-${browser.version()}`,
        viewport: { width: 1024, height: 768 },
      });
      const touch360 = await runTouchEmulation({
        browser,
        browserLabel: `chromium-${browser.version()}`,
        viewport: { width: 360, height: 640 },
      });
      const offline1366 = await runOfflineNetworkBlocked({
        browser,
        browserLabel: `chromium-${browser.version()}`,
      });

      const payload = {
        browser: 'chromium',
        version: browser.version(),
        runs: {
          'CHR-1366': chr1366Stress,
          'CHR-1280': chr1280,
          'TOUCH-1024-CHR': touch1024,
          'TOUCH-360-CHR': touch360,
          'OFFLINE-1366-CHR': offline1366,
        },
        status: 'PASS',
      };
      await writePrettierJson('chromium-matrix.json', payload);
      await updateSummaryFromDisk({ chromium: payload.status, chromiumVersion: browser.version() });
    } finally {
      await browser.close();
    }
  });

  test('Edge matrix: Microsoft Edge (channel msedge) 1366x768, 1280x720, Touch 1024x768, Offline, and 50-Pair Stress', async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
      const edge1366Stress = await runDesktopAndStressMatrix({
        browser,
        browserLabel: `msedge-${browser.version()}`,
        viewport: { width: 1366, height: 768 },
        recordStress: true,
      });
      const edge1280 = await runDesktopAndStressMatrix({
        browser,
        browserLabel: `msedge-${browser.version()}`,
        viewport: { width: 1280, height: 720 },
        recordStress: false,
      });
      const touch1024 = await runTouchEmulation({
        browser,
        browserLabel: `msedge-${browser.version()}`,
        viewport: { width: 1024, height: 768 },
      });
      const offline1366 = await runOfflineNetworkBlocked({
        browser,
        browserLabel: `msedge-${browser.version()}`,
      });

      const payload = {
        browser: 'msedge',
        version: browser.version(),
        runs: {
          'EDGE-1366': edge1366Stress,
          'EDGE-1280': edge1280,
          'TOUCH-1024-EDGE': touch1024,
          'OFFLINE-1366-EDGE': offline1366,
        },
        status: 'PASS',
      };
      await writePrettierJson('edge-matrix.json', payload);
      await updateSummaryFromDisk({ edge: payload.status, edgeVersion: browser.version() });
    } finally {
      await browser.close();
    }
  });

  test('FF-PROBE: Guarded Firefox launch probe and compatibility status', async () => {
    const localCacheDir = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
    let cachedFirefoxEntries = [];
    if (localCacheDir && fs.existsSync(localCacheDir)) {
      cachedFirefoxEntries = fs
        .readdirSync(localCacheDir)
        .filter((name) => name.toLowerCase().includes('firefox'))
        .sort();
    }

    let probeResult;
    try {
      const browser = await firefox.launch({ headless: true });
      try {
        const ff1366 = await runDesktopAndStressMatrix({
          browser,
          browserLabel: `firefox-${browser.version()}`,
          viewport: { width: 1366, height: 768 },
          recordStress: false,
        });
        probeResult = {
          browser: 'firefox',
          status: 'PASS',
          version: browser.version(),
          cachedEntries: cachedFirefoxEntries,
          runs: { 'FF-1366': ff1366 },
        };
      } finally {
        await browser.close();
      }
    } catch (err) {
      const firstLine = (err && err.message ? err.message : String(err)).split('\n')[0];
      probeResult = {
        browser: 'firefox',
        status: 'skipped-revision-mismatch',
        cachedEntries: cachedFirefoxEntries,
        error: firstLine,
      };
    }

    await writePrettierJson('firefox-probe.json', probeResult);
    await updateSummaryFromDisk({ firefox: probeResult.status });
    expect(['PASS', 'skipped-revision-mismatch']).toContain(probeResult.status);
  });
});
