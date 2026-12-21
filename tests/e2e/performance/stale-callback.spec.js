import { test, expect } from '@playwright/test';
import path from 'path';
import url from 'url';
import { VERSION } from '../../../src/config/version.js';

test.describe('Stale Callback and Resource Risks Characterization', () => {
  const fileUrl = url.pathToFileURL(
    path.resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`),
  ).href;
  const lessonPath = path.resolve('baseline/fixtures/lesson-v2.6.6-small.json');

  // Helper to set up clean error tracking per test with interaction phase
  function setupErrorTracking(page) {
    const pageErrors = [];
    const consoleErrors = [];
    let currentPhase = 'initialization';

    page.on('pageerror', (err) => {
      pageErrors.push({
        name: err.name || 'Error',
        message: err.message || String(err),
        stack: err.stack || '',
        phase: currentPhase,
      });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    return {
      pageErrors,
      consoleErrors,
      setPhase: (phase) => {
        currentPhase = phase;
      },
    };
  }

  // Helper to solve a Synapse round authentically
  async function solveSynapseRound(page) {
    const roundPairs = await page.evaluate(() => {
      return Array.from(
        document.querySelectorAll('#matchingPictureField .syn-node.syn-picture'),
      ).map((el) => el.dataset.pairId);
    });
    expect(roundPairs.length).toBeGreaterThan(0);

    for (const pairId of roundPairs) {
      await page.click(`#matchingWordField .syn-node.syn-word[data-pair-id="${pairId}"]`);
      await page.waitForTimeout(80);
      await page.click(`#matchingPictureField .syn-node.syn-picture[data-pair-id="${pairId}"]`);
      await page.waitForTimeout(650);
    }
  }

  // =========================================================================
  // ABOUT MODAL TESTS
  // =========================================================================

  test('About Modal authentic focus trap and lifecycle characterization (A-E)', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    // Initial state: About button is present in switcher
    const aboutBtn = page.locator('#aboutAppBtn');
    await expect(aboutBtn).toBeVisible();

    // Open modal
    await aboutBtn.click();
    // Wait for transition and focus trap timer (320ms)
    await page.waitForTimeout(350);

    // Criteria A & B: Expected active element inside dialog and visible
    const closeBtn = page.locator('#aboutCloseBtn');
    await expect(closeBtn).toBeVisible();
    const activeIdAfterOpen = await page.evaluate(() => document.activeElement.id);
    expect(activeIdAfterOpen).toBe('aboutCloseBtn');

    // Criteria C: Active-view ownership
    const viewOwnership = await page.evaluate(() => {
      return document.getElementById('memoryApp').style.display !== 'none' ? 'memoryApp' : 'other';
    });
    expect(viewOwnership).toBe('memoryApp');

    // Criteria D: No duplicate Tab handling / Tab and Shift+Tab stay trapped within modal
    await page.keyboard.press('Tab');
    const activeAfterTab1 = await page.evaluate(() => document.activeElement.id);
    expect(activeAfterTab1).toBe('aboutCloseBtn');

    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    const activeAfterShiftTab = await page.evaluate(() => document.activeElement.id);
    expect(activeAfterShiftTab).toBe('aboutCloseBtn');

    // Criteria E: Correct focus restoration to triggering button upon close
    await closeBtn.click();
    await page.waitForTimeout(100);
    const modalHidden = await page.evaluate(() => {
      const modal = document.getElementById('aboutModal');
      return modal.classList.contains('hidden') && modal.getAttribute('aria-hidden') === 'true';
    });
    expect(modalHidden).toBe(true);

    const activeIdAfterClose = await page.evaluate(() => document.activeElement.id);
    expect(activeIdAfterClose).toBe('aboutAppBtn');
    await expect(aboutBtn).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('About Modal race and lifecycle hardening (close before delay, reopen before delay, 5 repeated cycles, direct switch)', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    const aboutBtn = page.locator('#aboutAppBtn');
    const closeBtn = page.locator('#aboutCloseBtn');
    const modal = page.locator('#aboutModal');

    // 1. Close before delay (cancel pending activation)
    await aboutBtn.click();
    // Modal is opened, but delay (320ms) is still pending
    await page.waitForTimeout(50);
    await closeBtn.click();
    // Wait past the original 320ms timer to ensure it does not fire after close
    await page.waitForTimeout(350);

    const isHiddenAfterEarlyClose = await modal.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterEarlyClose).toBe(true);
    const activeAfterEarlyClose = await page.evaluate(() => document.activeElement.id);
    expect(activeAfterEarlyClose).toBe('aboutAppBtn');

    // 2. Reopen before previous delay executes
    await aboutBtn.click();
    await page.waitForTimeout(50);
    await closeBtn.click();
    await page.waitForTimeout(50);
    await aboutBtn.click();
    // Allow the second scheduled timer to complete
    await page.waitForTimeout(350);

    await expect(closeBtn).toBeVisible();
    await expect(closeBtn).toBeFocused();
    const activeAfterReopen = await page.evaluate(() => document.activeElement.id);
    expect(activeAfterReopen).toBe('aboutCloseBtn');

    // Close before next phase
    await closeBtn.click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('aboutAppBtn');

    // 3. Five repeated cycles
    for (let i = 1; i <= 5; i++) {
      await aboutBtn.click();
      await page.waitForTimeout(350);
      await expect(closeBtn).toBeVisible();
      await expect(closeBtn).toBeFocused();

      // Test Escape close route
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);

      const isHidden = await modal.evaluate(
        (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
      );
      expect(isHidden).toBe(true);
      expect(await page.evaluate(() => document.activeElement.id)).toBe('aboutAppBtn');
    }

    // 4. Direct application switch while timer pending
    await aboutBtn.click();
    await page.waitForTimeout(50); // timer pending
    // Directly switch to Teams
    await page.evaluate(() => {
      document.querySelector('.switcher-btn[data-target="teamsApp"]').click();
    });
    await page.waitForTimeout(350); // past 320ms delay

    // About modal must be closed/hidden, active view must be teamsApp
    const isModalClosedAfterSwitch = await modal.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isModalClosedAfterSwitch).toBe(true);

    const isTeamsActive = await page.evaluate(
      () => document.getElementById('teamsApp').style.display !== 'none',
    );
    expect(isTeamsActive).toBe(true);

    const activeViewId = await page.evaluate(() => {
      const activeEl = document.activeElement;
      return activeEl ? activeEl.id || activeEl.tagName : 'none';
    });
    // Active element must not be aboutCloseBtn
    expect(activeViewId).not.toBe('aboutCloseBtn');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  // =========================================================================
  // TEACHER PANEL TESTS
  // =========================================================================

  test('Teacher Panel authentic focus trap and lifecycle characterization (A-E)', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    // Switch to Scramble
    await page.click('#startScramble');
    await page.waitForTimeout(200);

    // Open Teacher panel
    const teacherBtn = page.locator('#teacherBtn');
    await expect(teacherBtn).toBeVisible();
    await teacherBtn.click();
    await page.waitForTimeout(350);

    // Criteria A & B: Expected active element inside dialog and visible
    const closeTeacherBtn = page.locator('#closeTeacherBtn');
    await expect(closeTeacherBtn).toBeVisible();
    const activeTagAfterOpen = await page.evaluate(() => document.activeElement.tagName);
    expect(['BUTTON', 'INPUT', 'TEXTAREA']).toContain(activeTagAfterOpen);

    // Criteria C: Active-view ownership
    const viewOwnership = await page.evaluate(() => {
      return document.getElementById('scrambleApp').style.display !== 'none'
        ? 'scrambleApp'
        : 'other';
    });
    expect(viewOwnership).toBe('scrambleApp');

    // Criteria D: Tab and Shift+Tab stay inside dialog
    await page.keyboard.press('Tab');
    const isInsideDialogTab = await page.evaluate(() => {
      const modal = document.getElementById('teacherModal');
      return modal.contains(document.activeElement);
    });
    expect(isInsideDialogTab).toBe(true);

    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    const isInsideDialogShiftTab = await page.evaluate(() => {
      const modal = document.getElementById('teacherModal');
      return modal.contains(document.activeElement);
    });
    expect(isInsideDialogShiftTab).toBe(true);

    // Criteria E: Correct focus restoration to triggering element upon close
    await closeTeacherBtn.click();
    await page.waitForTimeout(100);
    const modalHidden = await page.evaluate(() => {
      const modal = document.getElementById('teacherModal');
      return modal.classList.contains('hidden') && modal.getAttribute('aria-hidden') === 'true';
    });
    expect(modalHidden).toBe(true);

    const activeIdAfterClose = await page.evaluate(() => document.activeElement.id);
    expect(activeIdAfterClose).toBe('teacherBtn');
    await expect(teacherBtn).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Teacher Panel race and lifecycle hardening (close before delay, activity exit before delay, reopen before delay, 5 repeated cycles)', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, setPhase } = setupErrorTracking(page);
    setPhase('scramble_entry');
    await page.goto(fileUrl);

    // Switch to Scramble
    await page.click('#startScramble');
    await page.waitForTimeout(200);

    const teacherBtn = page.locator('#teacherBtn');
    const closeTeacherBtn = page.locator('#closeTeacherBtn');
    const teacherModal = page.locator('#teacherModal');

    // 1. Close before delay
    setPhase('close_before_delay');
    await teacherBtn.click();
    await page.waitForTimeout(50); // timer pending
    await closeTeacherBtn.click();
    await page.waitForTimeout(350); // past 320ms delay

    const isHiddenAfterEarlyClose = await teacherModal.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterEarlyClose).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('teacherBtn');

    // 2. Activity exit before delay
    setPhase('activity_exit_before_delay');
    await teacherBtn.click();
    await page.waitForTimeout(50); // timer pending
    await page.evaluate(() => document.getElementById('exitScramble').click());
    await page.waitForTimeout(350); // past 320ms delay

    const isTeacherHiddenAfterExit = await teacherModal.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isTeacherHiddenAfterExit).toBe(true);

    const isMemoryVisible = await page.evaluate(
      () => document.getElementById('memoryApp').style.display !== 'none',
    );
    expect(isMemoryVisible).toBe(true);

    const isScrambleHidden = await page.evaluate(
      () => document.getElementById('scrambleApp').style.display === 'none',
    );
    expect(isScrambleHidden).toBe(true);

    // Re-enter Scramble
    setPhase('scramble_reentry');
    await page.click('#startScramble');
    await page.waitForTimeout(200);

    // 3. Reopen before previous delay
    setPhase('reopen_before_delay');
    await teacherBtn.click();
    await page.waitForTimeout(50);
    await closeTeacherBtn.click();
    await page.waitForTimeout(50);
    await teacherBtn.click();
    await page.waitForTimeout(350);

    const isTeacherOpenAfterReopen = await teacherModal.evaluate(
      (el) => !el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'false',
    );
    expect(isTeacherOpenAfterReopen).toBe(true);
    const activeInsideAfterReopen = await page.evaluate(() => {
      const modal = document.getElementById('teacherModal');
      return modal.contains(document.activeElement);
    });
    expect(activeInsideAfterReopen).toBe(true);

    // Close
    setPhase('close_after_reopen');
    await closeTeacherBtn.click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('teacherBtn');

    // 4. Five repeated cycles
    setPhase('repeated_cycles');
    for (let i = 1; i <= 5; i++) {
      await teacherBtn.click();
      await page.waitForTimeout(350);
      const isOpen = await teacherModal.evaluate(
        (el) => !el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'false',
      );
      expect(isOpen).toBe(true);
      expect(
        await page.evaluate(() =>
          document.getElementById('teacherModal').contains(document.activeElement),
        ),
      ).toBe(true);

      // Escape close route
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);

      const isClosed = await teacherModal.evaluate(
        (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
      );
      expect(isClosed).toBe(true);
      expect(await page.evaluate(() => document.activeElement.id)).toBe('teacherBtn');
    }

    // Scramble onExit focus target repaired: zero page or console errors expected
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  // =========================================================================
  // CASINO REVIEW TESTS
  // =========================================================================

  test('Casino Review Overlay authentic focus trap and lifecycle characterization (A-E)', async ({
    page,
  }) => {
    page.on('dialog', async (d) => await d.accept());
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    // Load authentic lesson to enable Casino
    await page.setInputFiles('#loadLessonInput', lessonPath);
    await page.waitForTimeout(200);

    // Launch Casino
    await page.click('#startCasino');
    await page.waitForTimeout(300);

    // Open Review overlay
    const reviewBtn = page.locator('#reviewCards');
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();
    await page.waitForTimeout(100); // 50ms delay

    // Criteria A & B: Expected active element inside dialog and visible
    const closeReviewBtn = page.locator('#closeReviewCards');
    await expect(closeReviewBtn).toBeVisible();
    await expect
      .poll(async () => page.evaluate(() => document.activeElement.id), { timeout: 5000 })
      .toBe('closeReviewCards');

    // Criteria C: Active-view ownership
    const isCasinoBoardActive = await page.evaluate(() => {
      return document.getElementById('casinoBoard').style.display !== 'none';
    });
    expect(isCasinoBoardActive).toBe(true);

    // Criteria D: Tab navigation remains within overlay
    await page.keyboard.press('Tab');
    const isInsideOverlayTab = await page.evaluate(() => {
      const overlay = document.getElementById('casinoReviewOverlay');
      return overlay.contains(document.activeElement);
    });
    expect(isInsideOverlayTab).toBe(true);

    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    const isInsideOverlayShiftTab = await page.evaluate(() => {
      const overlay = document.getElementById('casinoReviewOverlay');
      return overlay.contains(document.activeElement);
    });
    expect(isInsideOverlayShiftTab).toBe(true);

    // Criteria E: Focus restoration to review trigger button upon close
    await closeReviewBtn.click();
    await page.waitForTimeout(100);
    const overlayHidden = await page.evaluate(() => {
      const overlay = document.getElementById('casinoReviewOverlay');
      return overlay.classList.contains('hidden') && overlay.getAttribute('aria-hidden') === 'true';
    });
    expect(overlayHidden).toBe(true);

    const activeIdAfterClose = await page.evaluate(() => document.activeElement.id);
    expect(activeIdAfterClose).toBe('reviewCards');
    await expect(reviewBtn).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Casino Review race and lifecycle hardening (close before delay, Escape before delay, activity exit before delay, reopen, 5 repeated cycles)', async ({
    page,
  }) => {
    page.on('dialog', async (d) => await d.accept());
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    await page.setInputFiles('#loadLessonInput', lessonPath);
    await page.waitForTimeout(200);
    await page.click('#startCasino');
    await page.waitForTimeout(300);

    const reviewBtn = page.locator('#reviewCards');
    const closeReviewBtn = page.locator('#closeReviewCards');
    const overlay = page.locator('#casinoReviewOverlay');

    // 1. Close before delay
    await reviewBtn.click();
    await page.waitForTimeout(15); // before 50ms timer
    await closeReviewBtn.click();
    await page.waitForTimeout(100); // past 50ms delay

    const isHiddenAfterEarlyClose = await overlay.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterEarlyClose).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('reviewCards');

    // 2. Escape before delay
    await reviewBtn.click();
    await page.waitForTimeout(15); // before 50ms timer
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);

    const isHiddenAfterEscape = await overlay.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterEscape).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('reviewCards');

    // 3. Activity exit before delay
    await reviewBtn.click();
    await page.waitForTimeout(15); // before 50ms timer
    await page.evaluate(() => document.getElementById('exitCasino').click());
    await page.waitForTimeout(100);

    const isHiddenAfterExit = await overlay.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterExit).toBe(true);

    const isCasinoHidden = await page.evaluate(
      () => document.getElementById('casinoBoard').style.display === 'none',
    );
    expect(isCasinoHidden).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('startCasino');

    // Re-enter Casino
    await page.click('#startCasino');
    await page.waitForTimeout(300);

    // 4. Reopen before previous delay
    await reviewBtn.click();
    await page.waitForTimeout(15);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(25);
    await reviewBtn.click();
    await page.waitForTimeout(80); // allow 50ms focus trap timer to fire
    await expect(closeReviewBtn).toBeVisible();
    await expect
      .poll(async () => page.evaluate(() => document.activeElement.id), { timeout: 5000 })
      .toBe('closeReviewCards');
    const isOpenAfterReopen = await overlay.evaluate(
      (el) => !el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'false',
    );
    expect(isOpenAfterReopen).toBe(true);

    // Close
    await closeReviewBtn.click();
    await page.waitForTimeout(50);
    await expect
      .poll(async () => page.evaluate(() => document.activeElement.id), { timeout: 5000 })
      .toBe('reviewCards');

    // 5. Five repeated cycles
    for (let i = 1; i <= 5; i++) {
      await reviewBtn.click();
      await page.waitForTimeout(100); // allow 50ms focus trap timer to fire
      await expect(closeReviewBtn).toBeVisible();
      await expect
        .poll(async () => page.evaluate(() => document.activeElement.id), { timeout: 5000 })
        .toBe('closeReviewCards');
      const isOpen = await overlay.evaluate(
        (el) => !el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'false',
      );
      expect(isOpen).toBe(true);

      // Escape close route
      await page.keyboard.press('Escape');
      await page.waitForTimeout(50);
      await expect
        .poll(async () => page.evaluate(() => document.activeElement.id), { timeout: 5000 })
        .toBe('reviewCards');

      const isClosed = await overlay.evaluate(
        (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
      );
      expect(isClosed).toBe(true);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  // =========================================================================
  // SYNAPSE COMPLETION TESTS
  // =========================================================================

  test('Synapse completion authentic focus trap and lifecycle characterization (A-E)', async ({
    page,
  }) => {
    page.on('dialog', async (d) => await d.accept());
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    // Load authentic lesson
    await page.setInputFiles('#loadLessonInput', lessonPath);
    await page.waitForTimeout(200);

    // Launch Synapse
    await page.click('#startMatching');
    await page.waitForTimeout(400);

    // Authentically solve the round
    await solveSynapseRound(page);

    // Wait for completion overlay & trap timer (320ms)
    await expect
      .poll(
        async () => {
          return await page.evaluate(() => {
            const overlay = document.getElementById('matchingCompleteOverlay');
            return overlay && overlay.contains(document.activeElement);
          });
        },
        { timeout: 10000 },
      )
      .toBe(true);

    // Criteria A & B: Expected active element inside dialog and visible
    const exitCompleteBtn = page.locator('#matchingExitComplete');
    await expect(exitCompleteBtn).toBeVisible();
    const isInsideCompletion = await page.evaluate(() => {
      const overlay = document.getElementById('matchingCompleteOverlay');
      return overlay.contains(document.activeElement);
    });
    expect(isInsideCompletion).toBe(true);

    // Criteria C: Active-view ownership
    const isSynapseActive = await page.evaluate(() => {
      return document.getElementById('matchingBoard').style.display !== 'none';
    });
    expect(isSynapseActive).toBe(true);

    // Criteria D: Tab and Shift+Tab remain within completion card
    await page.keyboard.press('Tab');
    const isStillInsideTab = await page.evaluate(() => {
      const overlay = document.getElementById('matchingCompleteOverlay');
      return overlay.contains(document.activeElement);
    });
    expect(isStillInsideTab).toBe(true);

    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    const isStillInsideShiftTab = await page.evaluate(() => {
      const overlay = document.getElementById('matchingCompleteOverlay');
      return overlay.contains(document.activeElement);
    });
    expect(isStillInsideShiftTab).toBe(true);

    // Criteria E: Restoration on Exit to startMatching button
    await exitCompleteBtn.click();
    await page.waitForTimeout(200);

    const overlayHidden = await page.evaluate(() => {
      const overlay = document.getElementById('matchingCompleteOverlay');
      return overlay.classList.contains('hidden') && overlay.getAttribute('aria-hidden') === 'true';
    });
    expect(overlayHidden).toBe(true);

    const activeIdAfterExit = await page.evaluate(() => document.activeElement.id);
    expect(activeIdAfterExit).toBe('startMatching');
    await expect(page.locator('#startMatching')).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Synapse completion race and lifecycle hardening (exit before activation, restart cleanup, repeated completion)', async ({
    page,
  }) => {
    page.on('dialog', async (d) => await d.accept());
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    await page.setInputFiles('#loadLessonInput', lessonPath);
    await page.waitForTimeout(200);

    // 1. Exit before activation
    await page.click('#startMatching');
    await page.waitForTimeout(400);

    await solveSynapseRound(page);

    // Overlay is shown immediately, timer (320ms) is pending. Exit immediately!
    await page.waitForTimeout(50);
    const exitCompleteBtn = page.locator('#matchingExitComplete');
    await exitCompleteBtn.click();
    // Wait past 320ms timer
    await page.waitForTimeout(350);

    const overlay = page.locator('#matchingCompleteOverlay');
    const isHiddenAfterEarlyExit = await overlay.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenAfterEarlyExit).toBe(true);

    const isSynapseHidden = await page.evaluate(
      () => document.getElementById('matchingBoard').style.display === 'none',
    );
    expect(isSynapseHidden).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('startMatching');

    // 2. Restart cleanup
    await page.click('#startMatching');
    await page.waitForTimeout(400);

    const restartBtn = page.locator('#restartMatching');
    await restartBtn.click();
    await page.waitForTimeout(200);

    const isHiddenOnRestart = await overlay.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isHiddenOnRestart).toBe(true);

    // 3. Repeated completion
    await solveSynapseRound(page);
    await expect
      .poll(
        async () => {
          return await page.evaluate(() => {
            const overlay = document.getElementById('matchingCompleteOverlay');
            return overlay && overlay.contains(document.activeElement);
          });
        },
        { timeout: 10000 },
      )
      .toBe(true);

    const isInsideCompletion = await page.evaluate(() => {
      return document.getElementById('matchingCompleteOverlay').contains(document.activeElement);
    });
    expect(isInsideCompletion).toBe(true);

    // Exit cleanly
    await page.click('#matchingExitComplete');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('startMatching');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  // =========================================================================
  // SYNAPSE DOM RETENTION
  // =========================================================================

  test('Synapse exit correctly removes transient DOM nodes without accumulating leak across multiple cycles', async ({
    page,
  }) => {
    page.on('dialog', async (d) => await d.accept());
    const { pageErrors, consoleErrors } = setupErrorTracking(page);
    await page.goto(fileUrl);

    // Load authentic lesson fixture
    await page.setInputFiles('#loadLessonInput', lessonPath);
    await page.waitForTimeout(300);

    // Cycle 1: Launch and measure picture/word field nodes
    await page.click('#startMatching');
    await page.waitForTimeout(500);

    const countCycle1 = await page.locator('#matchingPictureField > *').count();
    expect(countCycle1).toBeGreaterThan(0);

    // Exit through real control
    await page.click('#exitMatching');
    await page.waitForTimeout(400);

    // Cycle 2: Launch and verify exact node count stability
    await page.click('#startMatching');
    await page.waitForTimeout(500);
    const countCycle2 = await page.locator('#matchingPictureField > *').count();
    expect(countCycle2).toBe(countCycle1);

    // Cycle 3: Launch again and confirm flat node retention
    await page.click('#exitMatching');
    await page.waitForTimeout(400);
    await page.click('#startMatching');
    await page.waitForTimeout(500);
    const countCycle3 = await page.locator('#matchingPictureField > *').count();
    expect(countCycle3).toBe(countCycle1);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
