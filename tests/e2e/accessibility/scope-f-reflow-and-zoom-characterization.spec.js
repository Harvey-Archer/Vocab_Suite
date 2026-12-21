import { test, expect } from '@playwright/test';
import path from 'path';
import { openBaseline, FIXTURES_DIR } from '../baseline/helpers.js';

test.describe('Scope F Preflight: 200% Text Resizing, 320px Reflow & Zoom Characterization', () => {
  test.beforeEach(async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(600);
  });

  test('1. Desktop baseline layout integrity and 200% text scaling characterization', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Default desktop baseline (1280x720)
    const baseMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const body = document.body;
      return {
        docClientWidth: doc.clientWidth,
        docScrollWidth: doc.scrollWidth,
        bodyClientWidth: body.clientWidth,
        bodyScrollWidth: body.scrollWidth,
        rootFontSize: window.getComputedStyle(doc).fontSize,
      };
    });
    expect(baseMetrics.docClientWidth).toBe(1280);
    expect(baseMetrics.docScrollWidth).toBe(1280);
    expect(baseMetrics.rootFontSize).toBe('16px');

    // 200% Root text size scaling across F1 shell and setup
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.waitForTimeout(200);

    const scaledMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const body = document.body;
      const heading = document.querySelector('#memoryApp h1, #memoryApp h2, .app-title');
      const startBtn = document.getElementById('startGame');
      const sw = document.getElementById('appSwitcher');
      const swBtns = Array.from(sw ? sw.querySelectorAll('.switcher-btn') : []);
      const actionButtons = Array.from(
        document.querySelectorAll('#memoryApp button, #loadLessonLabel'),
      );
      const swRect = sw ? sw.getBoundingClientRect() : null;
      return {
        rootFontSize: window.getComputedStyle(doc).fontSize,
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        bodyScrollWidth: body.scrollWidth,
        hasDocHScrollbar: doc.scrollWidth > doc.clientWidth,
        headingFontSize: heading ? window.getComputedStyle(heading).fontSize : null,
        btnHeight: startBtn ? startBtn.getBoundingClientRect().height : 0,
        switcherButtonsFit: swBtns.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= 0 && r.right <= doc.clientWidth;
        }),
        switcherWithinViewport: swRect
          ? swRect.left >= 0 && swRect.right <= doc.clientWidth
          : false,
        buttonsWithinViewport: actionButtons.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= 0 && r.right <= doc.clientWidth;
        }),
      };
    });

    expect(scaledMetrics.rootFontSize).toBe('32px');
    expect(scaledMetrics.docScrollWidth).toBe(1280);
    expect(scaledMetrics.hasDocHScrollbar).toBe(false);
    expect(scaledMetrics.switcherButtonsFit).toBe(true);
    expect(scaledMetrics.switcherWithinViewport).toBe(true);
    expect(scaledMetrics.buttonsWithinViewport).toBe(true);
    // Button height adapts to text scaling without collapsing
    expect(scaledMetrics.btnHeight).toBeGreaterThan(30);

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. 320 CSS-pixel reflow and content clipping (F1 Acceptance vs F2 Characterized Gaps)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    // --- Part A: Memory Setup Reflow Acceptance (No Horizontal Overflow) ---
    const setupMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const body = document.body;
      const memoryApp = document.getElementById('memoryApp');
      const sw = document.getElementById('appSwitcher');
      const swBtns = Array.from(sw ? sw.querySelectorAll('.switcher-btn') : []);
      return {
        docClientWidth: doc.clientWidth,
        docScrollWidth: doc.scrollWidth,
        bodyClientWidth: body.clientWidth,
        bodyScrollWidth: body.scrollWidth,
        bodyOverflowX: window.getComputedStyle(body).overflowX,
        memoryScrollWidth: memoryApp ? memoryApp.scrollWidth : 0,
        switcherButtonsFit: swBtns.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= 0 && r.right <= 320;
        }),
      };
    });

    // F1 Acceptance: Document and body do not exceed 320px viewport
    expect(setupMetrics.docClientWidth).toBe(320);
    expect(setupMetrics.docScrollWidth).toBe(320);
    expect(setupMetrics.bodyClientWidth).toBe(320);
    expect(setupMetrics.bodyScrollWidth).toBe(320);
    expect(setupMetrics.memoryScrollWidth).toBeLessThanOrEqual(320);
    expect(setupMetrics.switcherButtonsFit).toBe(true);

    // --- Part B: Passing Views at 320px (Scramble and Teams) ---
    // Scramble activity reflow
    await page.click('#startScramble');
    await page.waitForTimeout(300);
    const scrambleMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('scrambleBoard');
      return {
        docClientWidth: doc.clientWidth,
        docScrollWidth: doc.scrollWidth,
        boardWidth: board ? board.getBoundingClientRect().width : 0,
      };
    });
    expect(scrambleMetrics.docScrollWidth).toBe(320);
    expect(scrambleMetrics.boardWidth).toBeLessThanOrEqual(320);
    await page.click('#exitScramble');
    await page.waitForTimeout(200);

    // Teams view reflow
    await page.click('.switcher-btn[data-target="teamsApp"]');
    await page.waitForTimeout(200);
    const teamsMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const teamsApp = document.getElementById('teamsApp');
      return {
        docClientWidth: doc.clientWidth,
        docScrollWidth: doc.scrollWidth,
        teamsWidth: teamsApp ? teamsApp.getBoundingClientRect().width : 0,
      };
    });
    expect(teamsMetrics.docScrollWidth).toBe(320);
    expect(teamsMetrics.teamsWidth).toBeLessThanOrEqual(320);
    await page.click('.switcher-btn[data-target="memoryApp"]');
    await page.waitForTimeout(200);

    // --- Part C: Mini-Scoreboard and Teacher Control Collision Repair Acceptance ---
    await page.click('#startScramble');
    await page.waitForTimeout(200);
    const collisionCheck = await page.evaluate(() => {
      const teacherBtn = document.getElementById('teacherBtn');
      const miniScore = document.getElementById('miniScoreboard');
      if (!teacherBtn || !miniScore) return { collision: true, hitTag: null, hitId: null };
      const tr = teacherBtn.getBoundingClientRect();
      const mr = miniScore.getBoundingClientRect();
      const overlap = !(
        tr.right < mr.left ||
        tr.left > mr.right ||
        tr.bottom < mr.top ||
        tr.top > mr.bottom
      );
      const hit = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2);
      return {
        collision: overlap,
        teacherRect: { left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom },
        miniScoreRect: { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom },
        hitTag: hit ? hit.tagName : null,
        hitId: hit ? hit.id : null,
      };
    });
    // F1 Acceptance: mini-scoreboard does not overlap teacherBtn
    expect(collisionCheck.collision).toBe(false);
    expect(collisionCheck.hitId).toBe('teacherBtn');

    // Authentic pointer click reaches teacherBtn and opens Teacher Modal
    await page.click('#teacherBtn');
    await page.waitForTimeout(400);
    const teacherModal = page.locator('#teacherModal');
    await expect(teacherModal).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await expect(teacherModal).not.toBeVisible();

    await page.click('#exitScramble');
    await page.waitForTimeout(200);

    // --- Part D: 200% Text Resizing at 320px Viewport (F1 Acceptance) ---
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.waitForTimeout(200);

    const scaled320Metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const body = document.body;
      const sw = document.getElementById('appSwitcher');
      const swBtns = Array.from(sw ? sw.querySelectorAll('.switcher-btn') : []);
      return {
        docScrollWidth: doc.scrollWidth,
        bodyScrollWidth: body.scrollWidth,
        switcherButtonsFit: swBtns.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= 0 && r.right <= 320;
        }),
      };
    });
    expect(scaled320Metrics.docScrollWidth).toBe(320);
    expect(scaled320Metrics.bodyScrollWidth).toBe(320);
    expect(scaled320Metrics.switcherButtonsFit).toBe(true);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('3. Scaled keyboard navigation and focus visibility across views', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    // Verify keyboard reaches lesson upload proxy at 320px
    const lessonLabel = page.locator('#loadLessonLabel');
    await lessonLabel.focus();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('loadLessonLabel');

    // Launch Scramble
    await page.locator('#startScramble').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Even though miniScoreboard collides with pointer, keyboard reaches teacherBtn
    const teacherBtn = page.locator('#teacherBtn');
    await teacherBtn.focus();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('teacherBtn');

    // Open Teacher modal with Enter
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const teacherModal = page.locator('#teacherModal');
    await expect(teacherModal).toBeVisible();

    // Dismiss with Escape key
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await expect(teacherModal).not.toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('teacherBtn');

    // Clean keyboard exit
    await page.locator('#exitScramble').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('startScramble');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Modals and overlays responsiveness (About Modal and Teacher Modal fit)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    // About modal fit at 320px
    await page.click('#aboutAppBtn');
    await page.waitForTimeout(200);
    const aboutFit = await page.evaluate(() => {
      const modal = document.getElementById('aboutModal');
      const dialog = modal ? modal.querySelector('.modal-content, .dialog-content') || modal : null;
      const rect = dialog ? dialog.getBoundingClientRect() : null;
      return {
        modalVisible: modal && window.getComputedStyle(modal).display !== 'none',
        rectWidth: rect ? rect.width : 0,
        fitsViewport: rect ? rect.right <= 320 && rect.left >= 0 : false,
      };
    });
    expect(aboutFit.modalVisible).toBe(true);
    expect(aboutFit.rectWidth).toBeLessThanOrEqual(320);

    // Escape dismisses About modal
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Positioned content and connector integrity characterization (Casino and Synapse)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    // --- Part A: Synapse Internal Layout & Connector Gaps at 320px ---
    await page.click('#startMatching');
    await page.waitForTimeout(300);

    const synapseMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('matchingBoard');
      const arena = board ? board.querySelector('.syn-arena') : null;
      const controls = board ? board.querySelector('.syn-controls') : null;
      const svg = document.getElementById('matchingSvgLayer');
      const wordCol = document.getElementById('matchingWordField');
      const picCol = document.getElementById('matchingPictureField');
      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        hasDocOverflow: doc.scrollWidth > doc.clientWidth,
        boardClientWidth: board ? board.clientWidth : 0,
        boardScrollWidth: board ? board.scrollWidth : 0,
        hasBoardPseudoOverflow: board ? board.scrollWidth > board.clientWidth : false,
        controlsScrollWidth: controls ? controls.scrollWidth : 0,
        controlsClientWidth: controls ? controls.clientWidth : 0,
        hasControlsOverflow: controls ? controls.scrollWidth > controls.clientWidth : false,
        arenaScrollWidth: arena ? arena.scrollWidth : 0,
        arenaClientWidth: arena ? arena.clientWidth : 0,
        hasArenaOverflow: arena ? arena.scrollWidth > arena.clientWidth : false,
        svgWidth: svg ? svg.getBoundingClientRect().width : 0,
        wordColRight: wordCol ? wordCol.getBoundingClientRect().right : 0,
        picColRight: picCol ? picCol.getBoundingClientRect().right : 0,
      };
    });

    // Characterize: document and arena do NOT overflow horizontally at 320px (must remain zero in F2B)
    expect(synapseMetrics.hasDocOverflow).toBe(false);
    expect(synapseMetrics.hasArenaOverflow).toBe(false);
    // Scope F2B Acceptance: controls overflow resolved at 320px via responsive wrapping
    expect(synapseMetrics.hasControlsOverflow).toBe(false);
    expect(synapseMetrics.controlsScrollWidth).toBeLessThanOrEqual(320);
    // Engine / decorative characterization: #matchingBoard scrollWidth is inflated by transformed #matchingBoard::before (perspective 3D tile); retained as engine characterization only, NOT an F2B acceptance failure, and NOT a target for P119 repair
    expect(synapseMetrics.hasBoardPseudoOverflow).toBe(true);
    expect(synapseMetrics.boardScrollWidth).toBeGreaterThan(320);

    await page.click('#exitMatching');
    await page.waitForTimeout(200);

    // --- Part B: Casino Absolute Positioning & Responsive Containment Acceptance at 320px ---
    await page.click('#startCasino');
    await page.waitForFunction(() => {
      const cards = Array.from(document.querySelectorAll('#casinoBoard .c-card'));
      return (
        cards.length > 0 && cards.every((c) => c.style.opacity === '1' && c.style.transition === '')
      );
    });

    const casinoMetrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('casinoBoard');
      const controls = board ? board.querySelector('.casino-controls') : null;
      const cards = Array.from(board ? board.querySelectorAll('.c-card') : []);
      const bRect = board ? board.getBoundingClientRect() : null;
      const cRect = controls ? controls.getBoundingClientRect() : null;
      const bClientLeft = bRect ? bRect.left + board.clientLeft : 0;
      const bClientRight = bRect ? bClientLeft + board.clientWidth : 0;
      const bClientBottom = bRect ? bRect.top + board.clientTop + board.clientHeight : 0;
      const allContained = cards.every((card) => {
        const r = card.getBoundingClientRect();
        return (
          r.left >= bClientLeft + 7.5 &&
          r.right <= bClientRight - 7.5 &&
          r.top >= (cRect ? cRect.bottom : 0) + 7.5 &&
          r.bottom <= bClientBottom - 7.5
        );
      });
      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        boardClientWidth: board ? board.clientWidth : 0,
        boardScrollWidth: board ? board.scrollWidth : 0,
        hasHorizontalOverflow: board ? board.scrollWidth > board.clientWidth : false,
        controlsScrollWidth: controls ? controls.scrollWidth : 0,
        controlsClientWidth: controls ? controls.clientWidth : 0,
        hasControlsOverflow: controls ? controls.scrollWidth > controls.clientWidth : false,
        cardCount: cards.length,
        allContained,
      };
    });

    // Scope F2C Acceptance: Casino board, controls, and cards fit cleanly within 320px viewport
    expect(casinoMetrics.docScrollWidth).toBeLessThanOrEqual(casinoMetrics.docClientWidth);
    expect(casinoMetrics.hasHorizontalOverflow).toBe(false);
    expect(casinoMetrics.boardScrollWidth).toBeLessThanOrEqual(320);
    expect(casinoMetrics.hasControlsOverflow).toBe(false);
    expect(casinoMetrics.cardCount).toBe(12);
    expect(casinoMetrics.allContained).toBe(true);

    await page.click('#exitCasino');
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('6. Scope F2 baseline characterization of complex activity layouts (Memory, Synapse, Casino)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(500);

    // --- Part A: Memory Active Grid F2A Acceptance at 320px & 200% Text ---
    await page.click('#startGame');
    await page.waitForTimeout(600);

    const memData = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('memoryBoard');
      const grid = document.getElementById('gameGrid');
      const cards = Array.from(grid ? grid.querySelectorAll('.m-card') : []);
      const exitBtn = document.getElementById('exitMemory');
      const peekBtn =
        document.getElementById('peekBtn') ||
        document.getElementById('peekCards') ||
        document.getElementById('revealAll');
      const statsEl = document.querySelector('#memoryApp .memory-stats');
      const movesEl = document.getElementById('matchMoves');
      const matchesEl = document.getElementById('matchCount');
      const textCard = cards.find((c) => c.querySelector('.word'));
      const wordEl = textCard ? textCard.querySelector('.word') : null;

      const gridStyle = window.getComputedStyle(grid);
      const colsTemplate = gridStyle.gridTemplateColumns || '';
      const colsCount = colsTemplate ? colsTemplate.split(' ').filter(Boolean).length : 0;

      const clipped = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.left < 0 || r.right > doc.clientWidth;
      });

      // Card-to-card overlap
      let overlapCount = 0;
      for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
          const r1 = cards[i].getBoundingClientRect();
          const r2 = cards[j].getBoundingClientRect();
          const xOverlap = Math.max(0, Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left));
          const yOverlap = Math.max(0, Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top));
          if (xOverlap > 1 && yOverlap > 1) overlapCount++;
        }
      }

      // Text clipping
      const textClipped = cards.filter((c) => {
        const w = c.querySelector('.word');
        return w ? w.scrollWidth > w.clientWidth + 1 || w.scrollHeight > w.clientHeight + 1 : false;
      });

      // Focus outline clipping on first card
      if (cards.length > 0) cards[0].focus();
      const r0 = cards[0] ? cards[0].getBoundingClientRect() : null;
      const focusOutlineClipped = r0 ? r0.left < 0 || r0.right > doc.clientWidth : false;

      const exitRect = exitBtn ? exitBtn.getBoundingClientRect() : null;
      const peekRect = peekBtn ? peekBtn.getBoundingClientRect() : null;

      return {
        cardCount: cards.length,
        clippedCount: clipped.length,
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        gridColumns: colsCount,
        overlapCount,
        textClippedCount: textClipped.length,
        focusOutlineClipped,
        exitVisible: exitRect ? exitRect.left >= 0 && exitRect.right <= doc.clientWidth : false,
        peekVisible: peekRect ? peekRect.left >= 0 && peekRect.right <= doc.clientWidth : false,
        firstCardHeight: cards[0] ? cards[0].getBoundingClientRect().height : 0,
        wordFontSize: wordEl ? parseFloat(window.getComputedStyle(wordEl).fontSize) : 0,
        statsFontSize: statsEl ? parseFloat(window.getComputedStyle(statsEl).fontSize) : 0,
        exitFontSize: exitBtn ? parseFloat(window.getComputedStyle(exitBtn).fontSize) : 0,
        movesFontSize: movesEl ? parseFloat(window.getComputedStyle(movesEl).fontSize) : 0,
        matchesFontSize: matchesEl ? parseFloat(window.getComputedStyle(matchesEl).fontSize) : 0,
      };
    });

    // F2A Acceptance: Zero card clipping, no horizontal overflow, responsive 2 columns
    expect(memData.cardCount).toBeGreaterThan(0);
    expect(memData.clippedCount).toBe(0);
    expect(memData.boardScrollWidth).toBeLessThanOrEqual(memData.boardClientWidth);
    expect(memData.docScrollWidth).toBeLessThanOrEqual(memData.docClientWidth);
    expect(memData.gridColumns).toBe(2);
    expect(memData.overlapCount).toBe(0);
    expect(memData.textClippedCount).toBe(0);
    expect(memData.focusOutlineClipped).toBe(false);
    expect(memData.exitVisible).toBe(true);
    expect(memData.peekVisible).toBe(true);

    // Keyboard operation: Tab and Enter to flip
    const firstCard = page.locator('.m-card').first();
    await firstCard.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const isFlipped = await firstCard.evaluate((el) => el.classList.contains('flipped'));
    expect(isFlipped).toBe(true);

    // Keyboard navigation to second card
    await page.keyboard.press('Tab');
    const secondCardFocused = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#gameGrid .m-card'));
      return document.activeElement === cards[1];
    });
    expect(secondCardFocused).toBe(true);

    // 200% root text preservation (WCAG 2.1 SC 1.4.4)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.waitForTimeout(200);

    const scaledData = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('memoryBoard');
      const overlay = document.querySelector('#memoryApp .memory-board-overlay');
      const grid = document.getElementById('gameGrid');
      const cards = Array.from(grid ? grid.querySelectorAll('.m-card') : []);
      const exitBtn = document.getElementById('exitMemory');
      const peekBtn =
        document.getElementById('peekBtn') ||
        document.getElementById('peekCards') ||
        document.getElementById('revealAll');
      const statsEl = document.querySelector('#memoryApp .memory-stats');
      const movesEl = document.getElementById('matchMoves');
      const matchesEl = document.getElementById('matchCount');
      const textCard = cards.find((c) => c.querySelector('.word'));
      const wordEl = textCard ? textCard.querySelector('.word') : null;

      const clipped = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.left < 0 || r.right > doc.clientWidth;
      });

      // Card-to-card overlap
      let overlapCount = 0;
      for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
          const r1 = cards[i].getBoundingClientRect();
          const r2 = cards[j].getBoundingClientRect();
          const xOverlap = Math.max(0, Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left));
          const yOverlap = Math.max(0, Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top));
          if (xOverlap > 1 && yOverlap > 1) overlapCount++;
        }
      }

      // Text clipping after genuine 200% scaling
      const textClipped = cards.filter((c) => {
        const w = c.querySelector('.word');
        return w ? w.scrollWidth > w.clientWidth + 1 || w.scrollHeight > w.clientHeight + 1 : false;
      });

      // Audit overflow: test board without relying on hidden overflow
      const prevBoardOverflow = board ? board.style.overflow : '';
      const prevOverlayOverflow = overlay ? overlay.style.overflowX : '';
      if (board) board.style.overflow = 'visible';
      if (overlay) overlay.style.overflowX = 'visible';
      const rawBoardScrollWidth = board ? board.scrollWidth : 0;
      const rawDocScrollWidth = doc.scrollWidth;
      if (board) board.style.overflow = prevBoardOverflow;
      if (overlay) overlay.style.overflowX = prevOverlayOverflow;

      const exitRect = exitBtn ? exitBtn.getBoundingClientRect() : null;
      const peekRect = peekBtn ? peekBtn.getBoundingClientRect() : null;

      return {
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        clippedCount: clipped.length,
        overlapCount,
        textClippedCount: textClipped.length,
        firstCardHeight: cards[0] ? cards[0].getBoundingClientRect().height : 0,
        rawBoardScrollWidth,
        rawDocScrollWidth,
        wordFontSize: wordEl ? parseFloat(window.getComputedStyle(wordEl).fontSize) : 0,
        statsFontSize: statsEl ? parseFloat(window.getComputedStyle(statsEl).fontSize) : 0,
        exitFontSize: exitBtn ? parseFloat(window.getComputedStyle(exitBtn).fontSize) : 0,
        movesFontSize: movesEl ? parseFloat(window.getComputedStyle(movesEl).fontSize) : 0,
        matchesFontSize: matchesEl ? parseFloat(window.getComputedStyle(matchesEl).fontSize) : 0,
        exitVisible: exitRect ? exitRect.left >= 0 && exitRect.right <= doc.clientWidth : false,
        peekVisible: peekRect ? peekRect.left >= 0 && peekRect.right <= doc.clientWidth : false,
      };
    });

    // Positive assertion: Computed font-size scaling ratio approximately doubles (~1.85 - 2.15)
    for (const ratio of [
      scaledData.wordFontSize / memData.wordFontSize,
      scaledData.statsFontSize / memData.statsFontSize,
      scaledData.exitFontSize / memData.exitFontSize,
      scaledData.movesFontSize / memData.movesFontSize,
      scaledData.matchesFontSize / memData.matchesFontSize,
    ]) {
      expect(ratio).toBeGreaterThanOrEqual(1.85);
      expect(ratio).toBeLessThanOrEqual(2.15);
    }

    // Positive assertion: Zero text clipping and zero card clipping at 200%
    expect(scaledData.clippedCount).toBe(0);
    expect(scaledData.overlapCount).toBe(0);
    expect(scaledData.textClippedCount).toBe(0);
    expect(scaledData.exitVisible).toBe(true);
    expect(scaledData.peekVisible).toBe(true);

    // Positive assertion: Grown card height to accommodate doubled text (min-height 140px)
    expect(scaledData.firstCardHeight).toBeGreaterThanOrEqual(140);

    // Positive assertion: No reliance on hidden overflow to mask clipped content
    expect(scaledData.rawBoardScrollWidth).toBeLessThanOrEqual(scaledData.boardClientWidth);
    expect(scaledData.rawDocScrollWidth).toBeLessThanOrEqual(scaledData.docClientWidth);
    expect(scaledData.boardScrollWidth).toBeLessThanOrEqual(scaledData.boardClientWidth);
    expect(scaledData.docScrollWidth).toBeLessThanOrEqual(scaledData.docClientWidth);

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.waitForTimeout(200);

    // Keyboard exit via Escape
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const activeAfterEscape = await page.evaluate(() => document.activeElement?.id);
    expect(activeAfterEscape).toBe('startGame');

    // Desktop preservation check (1280x720)
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(300);
    await page.click('#startGame');
    await page.waitForTimeout(500);

    const desktopData = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('memoryBoard');
      const grid = document.getElementById('gameGrid');
      const cards = Array.from(grid ? grid.querySelectorAll('.m-card') : []);
      const colsTemplate = window.getComputedStyle(grid).gridTemplateColumns || '';
      const colsCount = colsTemplate.split(' ').filter(Boolean).length;
      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        gridColumns: colsCount,
        firstCardWidth: cards[0] ? cards[0].getBoundingClientRect().width : 0,
      };
    });
    expect(desktopData.docScrollWidth).toBe(1280);
    expect(desktopData.boardScrollWidth).toBe(1280);
    // Unchanged desktop grid columns (preflight 5 columns for 24-card multi-round)
    expect(desktopData.gridColumns).toBe(5);
    // Desktop width tolerance against preflight (~117px-120px depending on scrollbar, tolerance within 3.5px of 118.5px)
    expect(desktopData.firstCardWidth).toBeGreaterThanOrEqual(115);
    expect(desktopData.firstCardWidth).toBeLessThanOrEqual(125);
    expect(Math.abs(desktopData.firstCardWidth - 118.5)).toBeLessThan(3.5);

    await page.click('#exitMemory');
    await page.waitForTimeout(200);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    // --- Part B: Synapse Responsive Zone & Connector Geometry Characterization ---
    await page.click('#startMatching');
    await page.waitForTimeout(400);

    const synData = await page.evaluate(() => {
      const board = document.getElementById('matchingBoard');
      const wordZone = document.getElementById('matchingWordField');
      const picZone = document.getElementById('matchingPictureField');
      const permSvg = document.getElementById('matchingPermanentSvg');
      const transSvg = document.getElementById('matchingTransientSvg');
      const wRect = wordZone ? wordZone.getBoundingClientRect() : {};
      const pRect = picZone ? picZone.getBoundingClientRect() : {};
      return {
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        hasBoardOverflow: board ? board.scrollWidth > board.clientWidth : false,
        isSideBySide: pRect.top < (wRect.bottom || 0) && (wRect.left || 0) > (pRect.left || 0),
        svgPresent: !!permSvg && !!transSvg,
      };
    });
    // Synapse maintains side-by-side columns with internal board overflow at 320px
    expect(synData.hasBoardOverflow).toBe(true);
    expect(synData.isSideBySide).toBe(true);
    expect(synData.svgPresent).toBe(true);

    await page.click('#exitMatching');
    await page.waitForTimeout(200);

    // --- Part C: Casino Positioned Cards & Review Belt Scope F2C Acceptance ---
    await page.click('#startCasino');
    await page.waitForFunction(() => {
      const cards = Array.from(document.querySelectorAll('#casinoBoard .c-card'));
      return (
        cards.length > 0 && cards.every((c) => c.style.opacity === '1' && c.style.transition === '')
      );
    });

    const casData = await page.evaluate(() => {
      const board = document.getElementById('casinoBoard');
      const controls = board ? board.querySelector('.casino-controls') : null;
      const cards = Array.from(board ? board.querySelectorAll('.c-card') : []);
      const doc = document.documentElement;
      const bRect = board.getBoundingClientRect();
      const cRect = controls.getBoundingClientRect();
      const bLeft = bRect.left + board.clientLeft;
      const bRight = bLeft + board.clientWidth;
      const bBottom = bRect.top + board.clientTop + board.clientHeight;
      const offscreen = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return (
          r.left < bLeft + 7.5 ||
          r.right > bRight - 7.5 ||
          r.top < cRect.bottom + 7.5 ||
          r.bottom > bBottom - 7.5 ||
          r.right > doc.clientWidth ||
          r.left < 0
        );
      });
      let overlapCount = 0;
      for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
          const a = cards[i].getBoundingClientRect();
          const b = cards[j].getBoundingClientRect();
          const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (ox > 1 && oy > 1) overlapCount++;
        }
      }
      return {
        cardCount: cards.length,
        offscreenCount: offscreen.length,
        overlapCount,
        boardScrollWidth: board.scrollWidth,
        boardClientWidth: board.clientWidth,
        cardWidth: cards[0] ? cards[0].getBoundingClientRect().width : 0,
        cardHeight: cards[0] ? cards[0].getBoundingClientRect().height : 0,
      };
    });
    // Scope F2C Acceptance: compact fit-fallback grid contains all cards with zero overlap at 320px
    expect(casData.cardCount).toBeGreaterThan(0);
    expect(casData.offscreenCount).toBe(0);
    expect(casData.overlapCount).toBe(0);
    expect(casData.boardScrollWidth).toBeLessThanOrEqual(casData.boardClientWidth);
    expect(casData.cardWidth).toBeLessThan(220);
    expect(casData.cardHeight).toBeLessThan(310);

    // Review belt acceptance
    await page.click('#reviewCards');
    await page.waitForTimeout(300);

    const beltData = await page.evaluate(() => {
      const overlay = document.getElementById('casinoReviewOverlay');
      const panel = overlay ? overlay.querySelector('.casino-review-panel') : null;
      const belt = document.getElementById('casinoReviewBelt');
      const closeBtn = document.getElementById('closeReviewCards');
      const pRect = panel ? panel.getBoundingClientRect() : null;
      const cRect = closeBtn ? closeBtn.getBoundingClientRect() : null;
      return {
        overlayVisible: overlay && !overlay.classList.contains('hidden'),
        hasBeltOverflow: belt ? belt.scrollWidth > belt.clientWidth : false,
        panelWithin90Vh: pRect ? pRect.height <= window.innerHeight * 0.9 + 1 : false,
        closeVisible: cRect
          ? cRect.left >= 0 &&
            cRect.right <= window.innerWidth &&
            cRect.top >= 0 &&
            cRect.bottom <= window.innerHeight
          : false,
      };
    });
    expect(beltData.overlayVisible).toBe(true);
    expect(beltData.hasBeltOverflow).toBe(true);
    expect(beltData.panelWithin90Vh).toBe(true);
    expect(beltData.closeVisible).toBe(true);

    await page.click('#closeReviewCards');
    await page.waitForTimeout(200);
    await page.click('#exitCasino');
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('7. Scope F2B characterization of Synapse responsive board, connector geometry, and text scaling gaps', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // --- 1. Desktop baseline preservation & connector endpoint geometry (1280x720) ---
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.click('#startMatching');
    await page.waitForTimeout(400);

    const desktopData = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('matchingBoard');
      const arena = board ? board.querySelector('.syn-arena') : null;
      const controls = board ? board.querySelector('.syn-controls') : null;
      const wordZone = document.getElementById('matchingWordField');
      const picZone = document.getElementById('matchingPictureField');
      const words = Array.from(wordZone ? wordZone.querySelectorAll('.syn-word') : []);
      const pics = Array.from(picZone ? picZone.querySelectorAll('.syn-picture') : []);
      const permSvg = document.getElementById('matchingPermanentSvg');
      const transSvg = document.getElementById('matchingTransientSvg');

      const wRect = wordZone ? wordZone.getBoundingClientRect() : null;
      const pRect = picZone ? picZone.getBoundingClientRect() : null;

      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        hasDocOverflow: doc.scrollWidth > doc.clientWidth,
        controlsScrollWidth: controls ? controls.scrollWidth : 0,
        controlsClientWidth: controls ? controls.clientWidth : 0,
        hasControlsOverflow: controls ? controls.scrollWidth > controls.clientWidth : false,
        arenaScrollWidth: arena ? arena.scrollWidth : 0,
        arenaClientWidth: arena ? arena.clientWidth : 0,
        hasArenaOverflow: arena ? arena.scrollWidth > arena.clientWidth : false,
        wordCount: words.length,
        picCount: pics.length,
        isSideBySide: wRect && pRect ? pRect.right <= wRect.left + 20 : false,
        svgLayersPresent: !!permSvg && !!transSvg,
      };
    });

    expect(desktopData.hasDocOverflow).toBe(false);
    expect(desktopData.hasControlsOverflow).toBe(false);
    expect(desktopData.hasArenaOverflow).toBe(false);
    expect(desktopData.wordCount).toBe(4);
    expect(desktopData.picCount).toBe(4);
    expect(desktopData.isSideBySide).toBe(true);
    expect(desktopData.svgLayersPresent).toBe(true);

    // Verify DOM zone order vs visual order (Words first in DOM, Pictures first visually via CSS order)
    const orderData = await page.evaluate(() => {
      const arena = document.getElementById('matchingArena');
      const children = Array.from(arena.children);
      const isWordsFirstInDom = children[0] && children[0].classList.contains('syn-zone--words');
      const isPicsSecondInDom = children[1] && children[1].classList.contains('syn-zone--pics');
      return { isWordsFirstInDom, isPicsSecondInDom };
    });
    expect(orderData.isWordsFirstInDom).toBe(true);
    expect(orderData.isPicsSecondInDom).toBe(true);

    // Make a match to verify permanent connector coordinate geometry
    const matchPair = await page.evaluate(() => {
      const words = Array.from(document.querySelectorAll('.syn-word'));
      const pics = Array.from(document.querySelectorAll('.syn-picture'));
      if (words.length === 0 || pics.length === 0) return null;
      const firstWord = words[0];
      const targetId = firstWord.dataset.pairId;
      return {
        wordSelector: `.syn-word[data-pair-id="${targetId}"]`,
        picSelector: `.syn-picture[data-pair-id="${targetId}"]`,
      };
    });

    expect(matchPair).not.toBeNull();
    await page.click(matchPair.wordSelector);
    await page.click(matchPair.picSelector);
    await page.waitForTimeout(200);

    const connectorData = await page.evaluate(({ wordSelector, picSelector }) => {
      const wordEl = document.querySelector(wordSelector);
      const picEl = document.querySelector(picSelector);
      const permSvg = document.getElementById('matchingPermanentSvg');
      const path = permSvg ? permSvg.querySelector('path') : null;
      if (!wordEl || !picEl || !path) return null;

      const board = document.getElementById('matchingBoard');
      const bRect = board.getBoundingClientRect();
      const wRect = wordEl.getBoundingClientRect();
      const pRect = picEl.getBoundingClientRect();

      // Synapse connector anchors: a = picture 'right' anchor, b = word 'left' anchor
      const expectedStartX = pRect.right - bRect.left;
      const expectedStartY = pRect.top + pRect.height / 2 - bRect.top;
      const expectedEndX = wRect.left - bRect.left;
      const expectedEndY = wRect.top + wRect.height / 2 - bRect.top;

      const d = path.getAttribute('d') || '';
      const mMatch = d.match(/M\s*([\d.]+)\s*[, ]\s*([\d.]+)/);
      const cMatch = d.match(/,\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*$/);
      const actualStartX = mMatch ? parseFloat(mMatch[1]) : 0;
      const actualStartY = mMatch ? parseFloat(mMatch[2]) : 0;
      const actualEndX = cMatch ? parseFloat(cMatch[1]) : 0;
      const actualEndY = cMatch ? parseFloat(cMatch[2]) : 0;

      const startError =
        Math.abs(actualStartX - expectedStartX) + Math.abs(actualStartY - expectedStartY);
      const endError = Math.abs(actualEndX - expectedEndX) + Math.abs(actualEndY - expectedEndY);

      return {
        pathCount: permSvg.querySelectorAll('path').length,
        startError,
        endError,
      };
    }, matchPair);

    expect(connectorData).not.toBeNull();
    expect(connectorData.pathCount).toBe(1);
    expect(connectorData.startError).toBe(0);
    // Synapse synPath intentionally introduces a 4px delta offset when vertical delta < 4px
    expect(connectorData.endError).toBeLessThanOrEqual(4);

    // Verify continuous RAF re-anchoring on viewport resize
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(
      () => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
    );

    const rafResizeData = await page.evaluate(({ wordSelector, picSelector }) => {
      const wordEl = document.querySelector(wordSelector);
      const picEl = document.querySelector(picSelector);
      const permSvg = document.getElementById('matchingPermanentSvg');
      const path = permSvg ? permSvg.querySelector('path') : null;
      if (!wordEl || !picEl || !path) return null;

      const board = document.getElementById('matchingBoard');
      const bRect = board.getBoundingClientRect();
      const wRect = wordEl.getBoundingClientRect();
      const pRect = picEl.getBoundingClientRect();

      const expStartX = pRect.right - bRect.left;
      const expStartY = pRect.top + pRect.height / 2 - bRect.top;
      const expEndX = wRect.left - bRect.left;
      const expEndY = wRect.top + wRect.height / 2 - bRect.top;

      const d = path.getAttribute('d') || '';
      const mMatch = d.match(/M\s*([\d.]+)\s*[, ]\s*([\d.]+)/);
      const cMatch = d.match(/,\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*$/);
      const actualStartX = mMatch ? parseFloat(mMatch[1]) : 0;
      const actualStartY = mMatch ? parseFloat(mMatch[2]) : 0;
      const actualEndX = cMatch ? parseFloat(cMatch[1]) : 0;
      const actualEndY = cMatch ? parseFloat(cMatch[2]) : 0;

      const startError = Math.abs(actualStartX - expStartX) + Math.abs(actualStartY - expStartY);
      const endError = Math.abs(actualEndX - expEndX) + Math.abs(actualEndY - expEndY);

      return { startError, endError };
    }, matchPair);
    expect(rafResizeData).not.toBeNull();
    expect(rafResizeData.startError).toBe(0);
    expect(rafResizeData.endError).toBeLessThanOrEqual(4);

    // --- 2. Characterize Synapse 320px and 360px reflow gaps (deliberate F2B preflight gaps) ---
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(
      () => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
    );

    const narrow320Data = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('matchingBoard');
      const arena = board ? board.querySelector('.syn-arena') : null;
      const controls = board ? board.querySelector('.syn-controls') : null;
      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        hasDocOverflow: doc.scrollWidth > doc.clientWidth,
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        hasBoardOverflow: board ? board.scrollWidth > board.clientWidth : false,
        controlsScrollWidth: controls ? controls.scrollWidth : 0,
        controlsClientWidth: controls ? controls.clientWidth : 0,
        hasControlsOverflow: controls ? controls.scrollWidth > controls.clientWidth : false,
        arenaScrollWidth: arena ? arena.scrollWidth : 0,
        arenaClientWidth: arena ? arena.clientWidth : 0,
        hasArenaOverflow: arena ? arena.scrollWidth > arena.clientWidth : false,
      };
    });

    // Document itself does not overflow horizontally (must remain zero in F2B)
    expect(narrow320Data.hasDocOverflow).toBe(false);
    // Arena currently zero horizontal overflow and must remain zero
    expect(narrow320Data.hasArenaOverflow).toBe(false);
    // Board reports overflow strictly due to decorative ::before pseudo-element transform; retained as engine characterization only, NOT an F2B acceptance failure and NOT a target for P119 repair
    expect(narrow320Data.hasBoardOverflow).toBe(true);
    expect(narrow320Data.boardScrollWidth).toBeGreaterThan(320);
    // Scope F2B Acceptance: controls overflow resolved on 320px viewport via responsive wrapping
    expect(narrow320Data.hasControlsOverflow).toBe(false);
    expect(narrow320Data.controlsScrollWidth).toBeLessThanOrEqual(320);

    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(
      () => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
    );

    const narrow360Data = await page.evaluate(() => {
      const doc = document.documentElement;
      const board = document.getElementById('matchingBoard');
      const arena = board ? board.querySelector('.syn-arena') : null;
      const controls = board ? board.querySelector('.syn-controls') : null;
      return {
        docScrollWidth: doc.scrollWidth,
        docClientWidth: doc.clientWidth,
        hasDocOverflow: doc.scrollWidth > doc.clientWidth,
        boardScrollWidth: board ? board.scrollWidth : 0,
        boardClientWidth: board ? board.clientWidth : 0,
        hasBoardOverflow: board ? board.scrollWidth > board.clientWidth : false,
        controlsScrollWidth: controls ? controls.scrollWidth : 0,
        controlsClientWidth: controls ? controls.clientWidth : 0,
        hasControlsOverflow: controls ? controls.scrollWidth > controls.clientWidth : false,
        arenaScrollWidth: arena ? arena.scrollWidth : 0,
        arenaClientWidth: arena ? arena.clientWidth : 0,
        hasArenaOverflow: arena ? arena.scrollWidth > arena.clientWidth : false,
      };
    });
    // Document and arena do not overflow horizontally at 360px
    expect(narrow360Data.hasDocOverflow).toBe(false);
    expect(narrow360Data.hasArenaOverflow).toBe(false);
    // Board reports decorative pseudo-element overflow (engine characterization only)
    expect(narrow360Data.hasBoardOverflow).toBe(true);
    expect(narrow360Data.boardScrollWidth).toBeGreaterThan(360);
    // Scope F2B Acceptance: controls overflow resolved on 360px viewport via responsive wrapping
    expect(narrow360Data.hasControlsOverflow).toBe(false);
    expect(narrow360Data.controlsScrollWidth).toBeLessThanOrEqual(360);

    // --- 3. Characterize 200% root text-resize gaps (WCAG SC 1.4.4 gap) ---
    // Measure normal 16px-root font sizes
    const normalFontSizes = await page.evaluate(() => {
      const word = document.querySelector('.syn-word');
      const hud = document.querySelector('.syn-hud-chip');
      const exitBtn = document.getElementById('exitMatching');
      const restartBtn = document.getElementById('restartMatching');
      const overlay = document.getElementById('matchingCompleteOverlay');
      overlay.classList.remove('hidden');
      const contBtn = document.getElementById('matchingContinue');
      const playAgainBtn = document.getElementById('matchingPlayAgain');
      const res = {
        word: word ? parseFloat(window.getComputedStyle(word).fontSize) : 0,
        hud: hud ? parseFloat(window.getComputedStyle(hud).fontSize) : 0,
        exitBtn: exitBtn ? parseFloat(window.getComputedStyle(exitBtn).fontSize) : 0,
        restartBtn: restartBtn ? parseFloat(window.getComputedStyle(restartBtn).fontSize) : 0,
        continueBtn: contBtn ? parseFloat(window.getComputedStyle(contBtn).fontSize) : 0,
        playAgainBtn: playAgainBtn ? parseFloat(window.getComputedStyle(playAgainBtn).fontSize) : 0,
      };
      overlay.classList.add('hidden');
      return res;
    });

    // Set 200% root font size (32px)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
    );

    const scaledFontSizes = await page.evaluate(() => {
      const doc = document.documentElement;
      const word = document.querySelector('.syn-word');
      const hud = document.querySelector('.syn-hud-chip');
      const exitBtn = document.getElementById('exitMatching');
      const restartBtn = document.getElementById('restartMatching');
      const overlay = document.getElementById('matchingCompleteOverlay');
      overlay.classList.remove('hidden');
      const contBtn = document.getElementById('matchingContinue');
      const playAgainBtn = document.getElementById('matchingPlayAgain');
      const res = {
        rootFontSize: window.getComputedStyle(doc).fontSize,
        word: word ? parseFloat(window.getComputedStyle(word).fontSize) : 0,
        hud: hud ? parseFloat(window.getComputedStyle(hud).fontSize) : 0,
        exitBtn: exitBtn ? parseFloat(window.getComputedStyle(exitBtn).fontSize) : 0,
        restartBtn: restartBtn ? parseFloat(window.getComputedStyle(restartBtn).fontSize) : 0,
        continueBtn: contBtn ? parseFloat(window.getComputedStyle(contBtn).fontSize) : 0,
        playAgainBtn: playAgainBtn ? parseFloat(window.getComputedStyle(playAgainBtn).fontSize) : 0,
      };
      overlay.classList.add('hidden');
      return res;
    });

    expect(scaledFontSizes.rootFontSize).toBe('32px');

    // Compute empirical scaling ratios (size32 / size16)
    const textScalingRatios = {
      word: scaledFontSizes.word / normalFontSizes.word,
      hud: scaledFontSizes.hud / normalFontSizes.hud,
      exitBtn: scaledFontSizes.exitBtn / normalFontSizes.exitBtn,
      restartBtn: scaledFontSizes.restartBtn / normalFontSizes.restartBtn,
      continueBtn: scaledFontSizes.continueBtn / normalFontSizes.continueBtn,
      playAgainBtn: scaledFontSizes.playAgainBtn / normalFontSizes.playAgainBtn,
    };

    // Scope F2B Acceptance: scalable typography ratios between 1.85 and 2.15 (target 2.00)
    expect(textScalingRatios.word).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.word).toBeLessThanOrEqual(2.15);
    expect(textScalingRatios.hud).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.hud).toBeLessThanOrEqual(2.15);
    expect(textScalingRatios.exitBtn).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.exitBtn).toBeLessThanOrEqual(2.15);
    expect(textScalingRatios.restartBtn).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.restartBtn).toBeLessThanOrEqual(2.15);
    expect(textScalingRatios.continueBtn).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.continueBtn).toBeLessThanOrEqual(2.15);
    expect(textScalingRatios.playAgainBtn).toBeGreaterThanOrEqual(1.85);
    expect(textScalingRatios.playAgainBtn).toBeLessThanOrEqual(2.15);

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
    );

    // --- 4. Keyboard operation at narrow layouts ---
    const kbData = await page.evaluate(() => {
      const focusable = Array.from(
        document.querySelectorAll(
          '#matchingBoard button, #matchingBoard [tabindex="0"], #matchingBoard [role="button"]',
        ),
      );
      return {
        count: focusable.length,
        allVisible: focusable.every((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }),
      };
    });
    expect(kbData.count).toBeGreaterThan(0);
    expect(kbData.allVisible).toBe(true);

    // --- 5. Permanent 200% completion-overlay gap check across viewports ---
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.evaluate(() => document.fonts.ready);

    const overlayViewports = [
      { w: 320, h: 640 },
      { w: 360, h: 640 },
      { w: 640, h: 320 },
    ];

    const overlayGapData = {};

    for (const vp of overlayViewports) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.evaluate(
        () =>
          new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
      );

      const vpMetrics = await page.evaluate(
        ({ vp }) => {
          const overlay = document.getElementById('matchingCompleteOverlay');
          const card = overlay ? overlay.querySelector('.syn-complete-card') : null;
          if (!overlay || !card) return null;

          overlay.classList.remove('hidden');

          const title = card.querySelector('h2');
          const msg = card.querySelector('p');
          const continueBtn = document.getElementById('matchingContinue');
          const playAgainBtn = document.getElementById('matchingPlayAgain');

          const doc = document.documentElement;
          const cRect = card.getBoundingClientRect();
          const tRect = title ? title.getBoundingClientRect() : null;
          const mRect = msg ? msg.getBoundingClientRect() : null;
          const contRect = continueBtn ? continueBtn.getBoundingClientRect() : null;
          const paRect = playAgainBtn ? playAgainBtn.getBoundingClientRect() : null;

          const style = window.getComputedStyle(card);
          const hasInternalScroll = style.overflowY === 'auto' || style.overflowY === 'scroll';
          const hasVerticalOverflow = cRect.height > vp.h;
          const hasHorizontalOverflow = doc.scrollWidth > vp.w || cRect.width > vp.w;

          // Focus reachability check
          continueBtn.focus();
          const focusOnContinue = document.activeElement === continueBtn;
          playAgainBtn.focus();
          const focusOnPlayAgain = document.activeElement === playAgainBtn;

          overlay.classList.add('hidden');

          return {
            cardWidth: cRect.width,
            cardHeight: cRect.height,
            titleBounds: tRect ? { width: tRect.width, height: tRect.height } : null,
            messageBounds: mRect ? { width: mRect.width, height: mRect.height } : null,
            continueBounds: contRect ? { width: contRect.width, height: contRect.height } : null,
            playAgainBounds: paRect ? { width: paRect.width, height: paRect.height } : null,
            hasHorizontalOverflow,
            hasVerticalOverflow,
            hasInternalScroll,
            actionReachability: focusOnContinue && focusOnPlayAgain,
            focusTrapBehavior:
              overlay.getAttribute('role') === 'dialog' || overlay.hasAttribute('aria-modal'),
          };
        },
        { vp },
      );

      overlayGapData[`${vp.w}x${vp.h}`] = vpMetrics;
    }

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.evaluate(() => document.fonts.ready);

    // Overlay fits within viewports horizontally
    expect(overlayGapData['320x640'].hasHorizontalOverflow).toBe(false);
    expect(overlayGapData['360x640'].hasHorizontalOverflow).toBe(false);
    expect(overlayGapData['640x320'].hasHorizontalOverflow).toBe(false);

    // Scope F2B Acceptance: card includes internal vertical scrolling and bounded height
    expect(overlayGapData['320x640'].hasInternalScroll).toBe(true);
    expect(overlayGapData['360x640'].hasInternalScroll).toBe(true);
    expect(overlayGapData['640x320'].hasInternalScroll).toBe(true);
    expect(overlayGapData['640x320'].hasVerticalOverflow).toBe(false);
    expect(overlayGapData['320x640'].actionReachability).toBe(true);
    expect(overlayGapData['640x320'].actionReachability).toBe(true);

    // --- 5b. Dynamic long-text node height expansion and zero vertical clipping at narrow width ---
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForTimeout(200);
    const dynamicNodeGrowthData = await page.evaluate(() => {
      const overlay = document.getElementById('matchingCompleteOverlay');
      if (overlay) overlay.classList.add('hidden');
      const arena = document.querySelector('#matchingBoard .syn-arena');
      const words = Array.from(document.querySelectorAll('#matchingBoard .syn-word'));
      const savedTexts = words.map((w) => w.textContent);
      if (words[0]) words[0].textContent = 'Cat';
      if (words[1]) {
        words[1].textContent =
          'This is an exceptionally long five line vocabulary text item crafted to verify multiline wrapping and dynamic node vertical expansion without any vertical clipping';
      }
      // Force synchronous layout
      const arenaRect = arena.getBoundingClientRect();
      const maxScroll = Math.max(0, arena.scrollHeight - arena.clientHeight);
      const measured = words.map((w) => {
        const r = w.getBoundingClientRect();
        const topRel = r.top - arenaRect.top + arena.scrollTop;
        const bottomRel = r.bottom - arenaRect.top + arena.scrollTop;
        return {
          height: r.height,
          scrollHeight: w.scrollHeight,
          clientHeight: w.clientHeight,
          scrollWidth: w.scrollWidth,
          clientWidth: w.clientWidth,
          clippedV: w.scrollHeight > w.clientHeight + 1,
          clippedH: w.scrollWidth > w.clientWidth + 1,
          reachable: topRel >= -2 && bottomRel <= maxScroll + arena.clientHeight + 2,
        };
      });
      let hasOverlap = false;
      const rects = words.map((w) => w.getBoundingClientRect());
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const xOv = Math.max(
            0,
            Math.min(rects[i].right, rects[j].right) - Math.max(rects[i].left, rects[j].left),
          );
          const yOv = Math.max(
            0,
            Math.min(rects[i].bottom, rects[j].bottom) - Math.max(rects[i].top, rects[j].top),
          );
          if (xOv * yOv > 0) hasOverlap = true;
        }
      }
      // Restore original text
      words.forEach((w, idx) => {
        w.textContent = savedTexts[idx];
      });
      return {
        shortHeight: measured[0] ? measured[0].height : 0,
        longHeight: measured[1] ? measured[1].height : 0,
        anyClippedV: measured.some((m) => m.clippedV),
        anyClippedH: measured.some((m) => m.clippedH),
        allReachable: measured.every((m) => m.reachable),
        hasOverlap,
        arenaScrollHeight: arena.scrollHeight,
        arenaClientHeight: arena.clientHeight,
      };
    });
    expect(dynamicNodeGrowthData.longHeight).toBeGreaterThan(dynamicNodeGrowthData.shortHeight);
    expect(dynamicNodeGrowthData.anyClippedV).toBe(false);
    expect(dynamicNodeGrowthData.anyClippedH).toBe(false);
    expect(dynamicNodeGrowthData.allReachable).toBe(true);
    expect(dynamicNodeGrowthData.hasOverlap).toBe(false);

    // --- 6. Connector lifecycle cleanup on exit and restart ---
    await page.click('#exitMatching');
    await page.waitForTimeout(300);

    const exitLifecycleData = await page.evaluate(() => {
      const permSvg = document.getElementById('matchingPermanentSvg');
      return {
        pathCount: permSvg ? permSvg.querySelectorAll('path').length : 0,
      };
    });
    expect(exitLifecycleData.pathCount).toBe(0);

    // Return to desktop and re-enter
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(200);
    await page.click('#startMatching');
    await page.waitForTimeout(300);

    const reenterData = await page.evaluate(() => {
      const permSvg = document.getElementById('matchingPermanentSvg');
      const transSvg = document.getElementById('matchingTransientSvg');
      return {
        permPathCount: permSvg ? permSvg.querySelectorAll('path').length : 0,
        activeTransPathCount: transSvg ? transSvg.querySelectorAll('path:not([hidden])').length : 0,
      };
    });
    expect(reenterData.permPathCount).toBe(0);
    expect(reenterData.activeTransPathCount).toBe(0);

    // Clean exit
    await page.click('#exitMatching');
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('8. Scope F2C acceptance of Casino responsive layout, drag/resize bounds, 200% text scaling, and Review Belt fit', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const waitCardsSettled = async () => {
      await page.waitForFunction(() => {
        const cards = Array.from(document.querySelectorAll('#casinoBoard .c-card'));
        return (
          cards.length > 0 &&
          cards.every((c) => c.style.opacity === '1' && c.style.transition === '')
        );
      });
    };

    const waitTwoRafs = async () => {
      await page.evaluate(
        () =>
          new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))),
      );
    };

    // 1. Desktop legacy preservation & retained desktop vertical overflow gap (1280x720)
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.click('#startCasino');
    await waitCardsSettled();

    const desktopMetrics = await page.evaluate(() => {
      const board = document.getElementById('casinoBoard');
      const cards = Array.from(board.querySelectorAll('.c-card'));
      const first = cards[0].getBoundingClientRect();
      const outX = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.left < 0 || r.right > window.innerWidth;
      }).length;
      const outY = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.top < 0 || r.bottom > window.innerHeight;
      }).length;
      return {
        cardCount: cards.length,
        firstWidth: Math.round(first.width),
        firstHeight: Math.round(first.height),
        firstInlineLeft: cards[0].style.left,
        firstInlineTop: cards[0].style.top,
        outX,
        outY,
      };
    });
    expect(desktopMetrics.cardCount).toBe(12);
    expect(desktopMetrics.firstWidth).toBe(220);
    expect(desktopMetrics.firstHeight).toBe(310);
    expect(desktopMetrics.firstInlineLeft).toBe('140px');
    expect(desktopMetrics.firstInlineTop).toBe('88px');
    expect(desktopMetrics.outX).toBe(0);
    // Retained legacy gap: 4 of 12 cards sit outside viewport vertically at 1280x720
    expect(desktopMetrics.outY).toBe(4);

    // 2. Wide -> narrow resize refits cards cleanly inside 320x640, then narrow -> wide restores legacy-fit
    await page.setViewportSize({ width: 320, height: 640 });
    await waitTwoRafs();
    const afterNarrowResize = await page.evaluate(() => {
      const board = document.getElementById('casinoBoard');
      const controls = board.querySelector('.casino-controls');
      const cards = Array.from(board.querySelectorAll('.c-card'));
      const bRect = board.getBoundingClientRect();
      const cRect = controls.getBoundingClientRect();
      const bLeft = bRect.left + board.clientLeft;
      const bRight = bLeft + board.clientWidth;
      const bBottom = bRect.top + board.clientTop + board.clientHeight;
      const uncontained = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return (
          r.left < bLeft + 7.5 ||
          r.right > bRight - 7.5 ||
          r.top < cRect.bottom + 7.5 ||
          r.bottom > bBottom - 7.5
        );
      }).length;
      return {
        boardScrollWidth: board.scrollWidth,
        boardClientWidth: board.clientWidth,
        controlsScrollWidth: controls.scrollWidth,
        controlsClientWidth: controls.clientWidth,
        uncontained,
      };
    });
    expect(afterNarrowResize.boardScrollWidth).toBeLessThanOrEqual(
      afterNarrowResize.boardClientWidth,
    );
    expect(afterNarrowResize.controlsScrollWidth).toBeLessThanOrEqual(
      afterNarrowResize.controlsClientWidth,
    );
    expect(afterNarrowResize.uncontained).toBe(0);

    await page.setViewportSize({ width: 1280, height: 720 });
    await waitTwoRafs();
    const restoredDesktopWidth = await page.evaluate(() => {
      const c = document.querySelector('#casinoBoard .c-card');
      return c ? Math.round(c.getBoundingClientRect().width) : 0;
    });
    expect(restoredDesktopWidth).toBe(220);

    // 3. Narrow boundary & landscape fit (881x720, 640x320, 360x640)
    for (const vp of [
      { width: 881, height: 720 },
      { width: 640, height: 320 },
      { width: 360, height: 640 },
    ]) {
      await page.setViewportSize(vp);
      await waitTwoRafs();
      const m = await page.evaluate(() => {
        const board = document.getElementById('casinoBoard');
        const controls = board.querySelector('.casino-controls');
        const mini = document.getElementById('miniScoreboard');
        const cards = Array.from(board.querySelectorAll('.c-card'));
        const bRect = board.getBoundingClientRect();
        const cRect = controls.getBoundingClientRect();
        const mRect =
          mini && !mini.classList.contains('hidden') ? mini.getBoundingClientRect() : null;
        const bLeft = bRect.left + board.clientLeft;
        const bRight = bLeft + board.clientWidth;
        const bBottom = bRect.top + board.clientTop + board.clientHeight;
        const uncontained = cards.filter((c) => {
          const r = c.getBoundingClientRect();
          return (
            r.left < bLeft + 7.5 ||
            r.right > bRight - 7.5 ||
            r.top < cRect.bottom + 7.5 ||
            r.bottom > bBottom - 7.5
          );
        }).length;
        const miniOv =
          mRect &&
          Array.from(controls.querySelectorAll('.btn')).some((btn) => {
            const r = btn.getBoundingClientRect();
            return !(
              r.right <= mRect.left + 0.5 ||
              r.left >= mRect.right - 0.5 ||
              r.bottom <= mRect.top + 0.5 ||
              r.top >= mRect.bottom - 0.5
            );
          });
        return {
          docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          boardOverflow: board.scrollWidth > board.clientWidth,
          controlsOverflow: controls.scrollWidth > controls.clientWidth,
          uncontained,
          miniOv: !!miniOv,
        };
      });
      expect(m.docOverflow).toBe(false);
      expect(m.boardOverflow).toBe(false);
      expect(m.controlsOverflow).toBe(false);
      expect(m.uncontained).toBe(0);
      expect(m.miniOv).toBe(false);
    }

    // 4. Retained keyboard-move gap & fit-fallback drag/Auto-Wash containment at 360x640
    const firstCard = page.locator('#casinoBoard .c-card').first();
    const posBeforeKb = await firstCard.evaluate((el) => ({
      left: el.style.left,
      top: el.style.top,
    }));
    await firstCard.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    const posAfterKb = await firstCard.evaluate((el) => ({
      left: el.style.left,
      top: el.style.top,
    }));
    expect(posAfterKb).toEqual(posBeforeKb);

    // Drag card aggressively toward bottom-right edge and verify containment clamp
    const cardBox = await firstCard.boundingBox();
    await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(358, 638, { steps: 6 });
    await page.mouse.up();
    const dragContained = await page.evaluate(() => {
      const board = document.getElementById('casinoBoard');
      const controls = board.querySelector('.casino-controls');
      const card = board.querySelector('.c-card');
      const bRect = board.getBoundingClientRect();
      const cRect = controls.getBoundingClientRect();
      const r = card.getBoundingClientRect();
      return (
        r.left >= bRect.left + board.clientLeft + 7.5 &&
        r.right <= bRect.left + board.clientLeft + board.clientWidth - 7.5 &&
        r.top >= cRect.bottom + 7.5 &&
        r.bottom <= bRect.top + board.clientTop + board.clientHeight - 7.5
      );
    });
    expect(dragContained).toBe(true);

    // Auto-Wash in fallback keeps all cards contained
    await page.click('#autoWash');
    await page.waitForTimeout(950);
    const washContained = await page.evaluate(() => {
      const board = document.getElementById('casinoBoard');
      const controls = board.querySelector('.casino-controls');
      const bRect = board.getBoundingClientRect();
      const cRect = controls.getBoundingClientRect();
      return Array.from(board.querySelectorAll('.c-card')).every((card) => {
        const r = card.getBoundingClientRect();
        return (
          r.left >= bRect.left + board.clientLeft + 7.5 &&
          r.right <= bRect.left + board.clientLeft + board.clientWidth - 7.5 &&
          r.top >= cRect.bottom + 7.5 &&
          r.bottom <= bRect.top + board.clientTop + board.clientHeight - 7.5
        );
      });
    });
    expect(washContained).toBe(true);

    // 5. 200% root text scaling ratios [1.85, 2.15] & Review Belt 90vh fit at 640x320
    const measureTargets = async () => {
      await page.click('#reviewCards');
      const res = await page.evaluate(() => {
        const overlay = document.getElementById('casinoReviewOverlay');
        const panel = overlay.querySelector('.casino-review-panel');
        const closeBtn = document.getElementById('closeReviewCards');
        const h2 = overlay.querySelector('.casino-review-header h2');
        const p = overlay.querySelector('.casino-review-header p');
        const rVocab = overlay.querySelector('.review-vocab');
        const footer = overlay.querySelector('.casino-review-footer');
        const cVocab = document.querySelector('#casinoBoard .c-front .vocab');
        const exitBtn = document.getElementById('exitCasino');
        const washBtn = document.getElementById('autoWash');
        const revBtn = document.getElementById('reviewCards');
        return {
          overlayVisImmediate: window.getComputedStyle(overlay).visibility === 'visible',
          panelHeight: panel.getBoundingClientRect().height,
          closeVisible:
            closeBtn.getBoundingClientRect().top >= 0 &&
            closeBtn.getBoundingClientRect().bottom <= window.innerHeight,
          fonts: {
            cardVocab: parseFloat(window.getComputedStyle(cVocab).fontSize),
            exitBtn: parseFloat(window.getComputedStyle(exitBtn).fontSize),
            washBtn: parseFloat(window.getComputedStyle(washBtn).fontSize),
            revBtn: parseFloat(window.getComputedStyle(revBtn).fontSize),
            h2: parseFloat(window.getComputedStyle(h2).fontSize),
            p: parseFloat(window.getComputedStyle(p).fontSize),
            closeBtn: parseFloat(window.getComputedStyle(closeBtn).fontSize),
            reviewVocab: parseFloat(window.getComputedStyle(rVocab).fontSize),
            footer: parseFloat(window.getComputedStyle(footer).fontSize),
          },
        };
      });
      await page.click('#closeReviewCards');
      return res;
    };

    const m16 = await measureTargets();
    expect(m16.overlayVisImmediate).toBe(true);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.evaluate(() => document.fonts.ready);
    await waitTwoRafs();

    // Verify #reviewCards is clickable at 320x640 @ 200% without #miniScoreboard interception
    await page.setViewportSize({ width: 320, height: 640 });
    await waitTwoRafs();
    const m32 = await measureTargets();
    for (const k of Object.keys(m16.fonts)) {
      const ratio = m32.fonts[k] / m16.fonts[k];
      expect(ratio).toBeGreaterThanOrEqual(1.85);
      expect(ratio).toBeLessThanOrEqual(2.15);
    }

    // Verify 640x320 @ 200% Review Panel fits within 90vh with close button visible
    await page.setViewportSize({ width: 640, height: 320 });
    await waitTwoRafs();
    const m640 = await measureTargets();
    expect(m640.panelHeight).toBeLessThanOrEqual(320 * 0.9 + 1);
    expect(m640.closeVisible).toBe(true);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await page.click('#exitCasino');
    await page.waitForTimeout(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
