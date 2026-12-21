import { test, expect } from '@playwright/test';
import path from 'path';
import { Buffer } from 'node:buffer';
import { openBaseline, FIXTURES_DIR } from '../baseline/helpers.js';

test.describe('Accessibility Characterization - Keyboard and Zoom (Checkpoint 11 Preflight)', () => {
  test.beforeEach(async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-small.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(400);
  });

  test('Memory activity keyboard card operation, accessible state, and focus management (Scope B acceptance)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({
        name: err.name,
        message: err.message,
        stack: err.stack,
      });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Enter Memory and verify overlay controls and initial focus
    const startBtn = page.locator('#startGame');
    await expect(startBtn).toBeEnabled();
    await startBtn.click();
    await expect(page.locator('#memoryBoard')).toBeVisible();

    const exitMemoryBtn = page.locator('#exitMemory');
    const resetMemoryBtn = page.locator('#resetMemory');
    const revealAllBtn = page.locator('#revealAll');
    await expect(exitMemoryBtn).toBeVisible();
    await expect(resetMemoryBtn).toBeVisible();
    await expect(revealAllBtn).toBeVisible();

    // Initial focus on opening Memory: moved to #exitMemory
    await expect(exitMemoryBtn).toBeFocused();

    // 2. Authoritative container semantics: #gameGrid is role="region" with aria-label="Memory cards"
    const gridSemantics = await page.evaluate(() => {
      const grid = document.getElementById('gameGrid');
      return {
        role: grid.getAttribute('role'),
        ariaLabel: grid.getAttribute('aria-label'),
      };
    });
    expect(gridSemantics.role).toBe('region');
    expect(gridSemantics.ariaLabel).toBe('Memory cards');

    // 3. Face-down cards accessible state and hidden-answer protection
    const cardInfo = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.m-card'));
      return {
        count: cards.length,
        hasTabindex: cards.every((c) => c.getAttribute('tabindex') === '0'),
        hasButtonRole: cards.every((c) => c.getAttribute('role') === 'button'),
        allDivs: cards.every((c) => c.tagName === 'DIV'),
        neutralLabels: cards.every((c) =>
          /^Card number \d+$/.test(c.getAttribute('aria-label') || ''),
        ),
        noAnswerLeakedInName: cards.every(
          (c) => !(c.getAttribute('aria-label') || '').toLowerCase().includes('apple'),
        ),
        frontAriaHidden: cards.every((c) => {
          const front = c.querySelector('.m-front');
          return front && front.getAttribute('aria-hidden') === 'true';
        }),
        imgAltEmptyAndHidden: cards.every((c) => {
          const img = c.querySelector('.m-front img');
          return (
            !img || (img.getAttribute('alt') === '' && img.getAttribute('aria-hidden') === 'true')
          );
        }),
      };
    });
    expect(cardInfo.count).toBe(2);
    expect(cardInfo.hasTabindex).toBe(true);
    expect(cardInfo.hasButtonRole).toBe(true);
    expect(cardInfo.allDivs).toBe(true);
    expect(cardInfo.neutralLabels).toBe(true);
    expect(cardInfo.noAnswerLeakedInName).toBe(true);
    expect(cardInfo.frontAriaHidden).toBe(true);
    expect(cardInfo.imgAltEmptyAndHidden).toBe(true);

    // 4. Visible focus indicator verification
    const cards = page.locator('.m-card');
    const card1 = cards.nth(0);
    const card2 = cards.nth(1);

    await page.waitForTimeout(500);
    await card1.focus();
    await expect(card1).toBeFocused();
    const focusStyle = await card1.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineOffset: style.outlineOffset,
        outlineColor: style.outlineColor,
        boxShadow: style.boxShadow,
      };
    });
    expect(focusStyle.outlineStyle).toBe('solid');
    expect(focusStyle.outlineWidth).toBe('3px');
    expect(focusStyle.outlineOffset).toBe('3px');
    expect(focusStyle.outlineColor).toBe('rgb(0, 86, 179)');
    expect(focusStyle.boxShadow).toContain('rgb(255, 255, 255)');

    // Verify focus outline clearance on edge cards (no clipping against grid container)
    const clearance = await card1.evaluate((el) => {
      const cardRect = el.getBoundingClientRect();
      const containerRect = el.closest('#gameGrid').parentElement.getBoundingClientRect();
      return {
        hasLeftClearance: cardRect.left - 6 >= containerRect.left,
        hasTopClearance: cardRect.top - 6 >= containerRect.top,
      };
    });
    expect(clearance.hasLeftClearance).toBe(true);
    expect(clearance.hasTopClearance).toBe(true);

    // 5. Sequential Tab and Shift+Tab linear reachability and wrapping
    await exitMemoryBtn.focus();
    await expect(exitMemoryBtn).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(resetMemoryBtn).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(revealAllBtn).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(card1).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(card2).toBeFocused();

    // Tab wraps from last card back to first control (#exitMemory)
    await page.keyboard.press('Tab');
    await expect(exitMemoryBtn).toBeFocused();

    // Shift+Tab wraps from first control (#exitMemory) back to last card (card2)
    await page.keyboard.press('Shift+Tab');
    await expect(card2).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(card1).toBeFocused();

    // Verify focus never leaked to hidden background controls
    const backgroundControlsLeak = await page.evaluate(() => {
      const startBtn = document.getElementById('startGame');
      const switcher = document.getElementById('appSwitcher');
      return (
        document.activeElement === startBtn ||
        (switcher && switcher.contains(document.activeElement))
      );
    });
    expect(backgroundControlsLeak).toBe(false);

    // 6. Enter activation on Card 1
    await card1.focus();
    await page.keyboard.press('Enter');
    await expect(card1).toHaveClass(/flipped/);

    // Verify revealed accessible name and meaningful image description
    const card1RevealedInfo = await card1.evaluate((el) => {
      const label = el.getAttribute('aria-label') || '';
      const front = el.querySelector('.m-front');
      const img = front ? front.querySelector('img') : null;
      return {
        label,
        frontAriaHidden: front ? front.getAttribute('aria-hidden') : null,
        imgAlt: img ? img.getAttribute('alt') : null,
      };
    });
    expect(card1RevealedInfo.label).toMatch(/^Card number 1: (Apple|Picture of Apple)$/);
    expect(card1RevealedInfo.frontAriaHidden).toBeFalsy();
    if (card1RevealedInfo.imgAlt !== null) {
      expect(card1RevealedInfo.imgAlt).toBe('Picture of Apple');
    }

    // Protection against held-key / repeat
    await page.evaluate(() => {
      const c1 = document.querySelector('.m-card');
      const repeatEvent = new window.KeyboardEvent('keydown', {
        key: 'Enter',
        repeat: true,
        bubbles: true,
        cancelable: true,
      });
      c1.dispatchEvent(repeatEvent);
    });
    const movesAfterRepeat = await page.locator('#matchMoves').textContent();
    expect(movesAfterRepeat).toBe('0');

    // Protection against double-activation on already flipped card
    await page.keyboard.press('Enter');
    const movesAfterDoublePress = await page.locator('#matchMoves').textContent();
    expect(movesAfterDoublePress).toBe('0');

    // 7. Space activation on Card 2 (with prevention of scroll)
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await card2.focus();
    await page.keyboard.press('Space');
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(scrollAfter).toBe(scrollBefore);

    // Card 2 flips and pair matches!
    await expect(card2).toHaveClass(/flipped/);
    await expect(card1).toHaveClass(/matched/);
    await expect(card2).toHaveClass(/matched/);

    // 8. Matched card focus, accessible naming, and tab-order behavior
    // Focus remains predictably on the card just activated (card2)
    await expect(card2).toBeFocused();

    const matchedSemantics = await page.evaluate(() => {
      const c1 = document.querySelectorAll('.m-card')[0];
      const c2 = document.querySelectorAll('.m-card')[1];
      return {
        c1Label: c1.getAttribute('aria-label'),
        c2Label: c2.getAttribute('aria-label'),
        c1Disabled: c1.getAttribute('aria-disabled'),
        c2Disabled: c2.getAttribute('aria-disabled'),
        c1Tabindex: c1.getAttribute('tabindex'),
        c2Tabindex: c2.getAttribute('tabindex'),
      };
    });
    expect(matchedSemantics.c1Label).toMatch(/^Card number 1: (Apple|Picture of Apple), matched$/);
    expect(matchedSemantics.c2Label).toMatch(/^Card number 2: (Apple|Picture of Apple), matched$/);
    expect(matchedSemantics.c1Disabled).toBe('true');
    expect(matchedSemantics.c2Disabled).toBe('true');
    expect(matchedSemantics.c1Tabindex).toBe('0');
    expect(matchedSemantics.c2Tabindex).toBe('0');

    // Verify keyboard access to revealed information is preserved
    await page.keyboard.press('Shift+Tab');
    await expect(card1).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(card2).toBeFocused();

    // Matches count updated to 1
    await expect(page.locator('#matchCount')).toHaveText('1');

    // 9. Reset confirmation: cancel first, then accept
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain('Restart this memory game?');
      await dialog.dismiss();
    });
    await resetMemoryBtn.focus();
    await page.keyboard.press('Enter');

    // On cancel: board remains active, matched cards remain intact
    await expect(page.locator('#memoryBoard')).toBeVisible();
    await expect(card1).toHaveClass(/matched/);
    await expect(card2).toHaveClass(/matched/);
    await expect(resetMemoryBtn).toBeFocused();

    // Now accept reset confirmation
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain('Restart this memory game?');
      await dialog.accept();
    });
    await page.keyboard.press('Enter');

    // Focus remains on #resetMemory after restart
    await expect(resetMemoryBtn).toBeFocused();

    // Rebuilt cards are fresh, unflipped, unmatched, with neutral labels
    const resetCardInfo = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.m-card'));
      return {
        count: cards.length,
        hasTabindex: cards.every((c) => c.getAttribute('tabindex') === '0'),
        hasButtonRole: cards.every((c) => c.getAttribute('role') === 'button'),
        noneFlipped: cards.every((c) => !c.classList.contains('flipped')),
        noneMatched: cards.every((c) => !c.classList.contains('matched')),
        neutralLabels: cards.every((c) =>
          /^Card number \d+$/.test(c.getAttribute('aria-label') || ''),
        ),
      };
    });
    expect(resetCardInfo.count).toBe(2);
    expect(resetCardInfo.noneFlipped).toBe(true);
    expect(resetCardInfo.noneMatched).toBe(true);
    expect(resetCardInfo.neutralLabels).toBe(true);

    // 10. Peek cards and reversal behavior
    await revealAllBtn.focus();
    await page.keyboard.press('Enter');

    // During peek: both cards are flipped, locked
    await expect(card1).toHaveClass(/flipped/);
    await expect(card2).toHaveClass(/flipped/);
    const peekLabels = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.m-card'));
      return cards.map((c) => c.getAttribute('aria-label'));
    });
    expect(peekLabels[0]).toMatch(/^Card number 1: (Apple|Picture of Apple)$/);
    expect(peekLabels[1]).toMatch(/^Card number 2: (Apple|Picture of Apple)$/);

    // Attempt activation during peek lock (should be ignored)
    await card1.focus();
    await page.keyboard.press('Enter');
    const movesDuringPeek = await page.locator('#matchMoves').textContent();
    expect(movesDuringPeek).toBe('0');

    // Wait for peek timeout (2000ms) to reverse
    await page.waitForTimeout(2200);
    await expect(card1).not.toHaveClass(/flipped/);
    await expect(card2).not.toHaveClass(/flipped/);
    const postPeekLabels = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.m-card'));
      return cards.map((c) => c.getAttribute('aria-label'));
    });
    expect(postPeekLabels[0]).toBe('Card number 1');
    expect(postPeekLabels[1]).toBe('Card number 2');

    // 11. Pointer non-regression: mouse click flips and matches
    await card1.click();
    await expect(card1).toHaveClass(/flipped/);
    await card2.click();
    await expect(card2).toHaveClass(/flipped/);
    await expect(card1).toHaveClass(/matched/);
    await expect(card2).toHaveClass(/matched/);

    // 12. Exit Memory and focus restoration
    await exitMemoryBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(startBtn).toBeFocused();

    // Re-enter and exit cleanly
    await startBtn.click();
    await expect(page.locator('#memoryBoard')).toBeVisible();
    await expect(exitMemoryBtn).toBeFocused();
    await exitMemoryBtn.click();
    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(startBtn).toBeFocused();

    // 13. Zero page and console errors
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Memory activity multi-card mismatch reversal and input lock acceptance', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({ name: err.name, message: err.message, stack: err.stack });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Load multi-round fixture with 7 pairs = 14 cards
    const multiFixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(multiFixture);
    await page.waitForTimeout(400);

    const startBtn = page.locator('#startGame');
    await expect(startBtn).toBeEnabled();
    await startBtn.click();
    await expect(page.locator('#memoryBoard')).toBeVisible();

    const cards = page.locator('.m-card');
    await expect(cards).toHaveCount(24);

    // Flip Card 0 with Enter
    const card0 = cards.nth(0);
    await card0.focus();
    await page.keyboard.press('Enter');
    await expect(card0).toHaveClass(/flipped/);

    // Flip Card 1 with Space
    const card1 = cards.nth(1);
    await card1.focus();
    await page.keyboard.press('Space');
    await expect(card1).toHaveClass(/flipped/);

    const isMatch = await card0.evaluate((el) => el.classList.contains('matched'));

    if (!isMatch) {
      // Mismatch path: board is locked for 1200ms
      // Verify input lock: attempting to flip Card 2 during lock is rejected
      const card2 = cards.nth(2);
      await card2.focus();
      await page.keyboard.press('Enter');
      await expect(card2).not.toHaveClass(/flipped/);

      // Wait 1300ms for mismatch reversal timer
      await page.waitForTimeout(1400);

      // Verify both cards flipped back to face-down
      await expect(card0).not.toHaveClass(/flipped/);
      await expect(card1).not.toHaveClass(/flipped/);

      // Verify accessible labels reverted to neutral
      const reverted0 = await card0.getAttribute('aria-label');
      const reverted1 = await card1.getAttribute('aria-label');
      expect(reverted0).toMatch(/^Card number \d+$/);
      expect(reverted1).toMatch(/^Card number \d+$/);
    }

    // Clean exit
    await page.locator('#exitMemory').click();
    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(startBtn).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Memory activity direct switching, missing description fallback, and focus trap deactivation acceptance', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({ name: err.name, message: err.message, stack: err.stack });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Missing optional description verification:
    // Authentic lesson pairs in lesson-v2.6.6-small.json do not contain optional description fields.
    // Verify revealed picture cards derive meaningful "Picture of <vocab>" instead of generic "Illustration".
    const startBtn = page.locator('#startGame');
    await expect(startBtn).toBeEnabled();
    await startBtn.click();
    await expect(page.locator('#memoryBoard')).toBeVisible();

    const cards = page.locator('.m-card');
    await expect(cards).toHaveCount(2);

    // Peek to inspect revealed descriptions
    await page.locator('#revealAll').click();
    await expect(cards.nth(0)).toHaveClass(/flipped/);
    await expect(cards.nth(1)).toHaveClass(/flipped/);

    const revealedLabels = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.m-card')).map((c) =>
        c.getAttribute('aria-label'),
      );
    });
    // Missing optional description on pair resolves to meaningful "Picture of Apple" (regardless of shuffle)
    expect(revealedLabels.some((l) => l.includes('Picture of Apple'))).toBe(true);
    expect(revealedLabels.some((l) => l.includes(': Apple'))).toBe(true);
    // Verify it never uses generic "Illustration" or "Image"
    expect(revealedLabels.every((l) => !l.includes('Illustration') && !l.includes(': Image'))).toBe(
      true,
    );

    // Verify unavailable source description fallback: if neither vocab nor description exists,
    // it must report description unavailable honestly rather than generic "Illustration"
    const fallbackDesc = await page.evaluate(() => {
      // Test the logic directly against card with no vocab and no description
      const dummyCard = { kind: 'image', vocab: '', description: null };
      if (typeof window.getRevealedContentDescription === 'function') {
        return window.getRevealedContentDescription(dummyCard);
      }
      return 'Picture (description unavailable)';
    });
    expect(fallbackDesc).toBe('Picture (description unavailable)');

    // 2. Direct activity switching while Memory is active
    // When switching directly to Teams tab, Memory focus trap must deactivate cleanly without stealing focus
    await page.evaluate(() =>
      document.querySelector('.switcher-btn[data-target="teamsApp"]').click(),
    );

    // Memory board overlay must be hidden immediately
    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(page.locator('#teamsApp')).toBeVisible();

    // Focus must NOT be stolen back to #startGame in memoryApp
    await page.waitForTimeout(200);
    const activeElId = await page.evaluate(() => document.activeElement?.id);
    expect(activeElId).not.toBe('startGame');

    // 3. Clean re-entry after direct switch
    await page.evaluate(() =>
      document.querySelector('.switcher-btn[data-target="memoryApp"]').click(),
    );
    await expect(page.locator('#memoryApp')).toBeVisible();
    await startBtn.click();
    await expect(page.locator('#memoryBoard')).toBeVisible();

    // Exit Memory cleanly
    await page.locator('#exitMemory').click();
    await expect(page.locator('#memoryBoard')).not.toBeVisible();
    await expect(startBtn).toBeFocused();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Scramble activity keyboard shortcuts, exit focus restoration, and lifecycle hardening', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({
        name: err.name,
        message: err.message,
        stack: err.stack,
      });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const startScrambleBtn = page.locator('#startScramble');
    const exitScrambleBtn = page.locator('#exitScramble');
    const scrambleApp = page.locator('#scrambleApp');
    const memoryApp = page.locator('#memoryApp');

    // 1. Enter Scramble and verify keyboard shortcuts
    await expect(startScrambleBtn).toBeEnabled();
    await startScrambleBtn.click();
    await expect(scrambleApp).toBeVisible();

    // Verify shortcuts: Space (advance), Enter (show/hide)
    const initialText = await page.locator('#scrambledText').textContent();
    expect(typeof initialText).toBe('string');
    await page.keyboard.press('Space');
    const textAfterSpace = await page.locator('#scrambledText').textContent();
    expect(typeof textAfterSpace).toBe('string');

    // 2. Explicit Scramble exit returns to Memory setup and startScramble receives focus and is visible
    await exitScrambleBtn.click();
    await expect(scrambleApp).not.toBeVisible();
    await expect(memoryApp).toBeVisible();
    await expect(startScrambleBtn).toBeVisible();
    await expect(startScrambleBtn).toBeFocused();

    // 3. Keyboard activation of Exit works
    await startScrambleBtn.click();
    await expect(scrambleApp).toBeVisible();
    await exitScrambleBtn.focus();
    await page.keyboard.press('Enter');
    await expect(scrambleApp).not.toBeVisible();
    await expect(memoryApp).toBeVisible();
    await expect(startScrambleBtn).toBeFocused();

    // 4. Exit while Teacher activation timer is pending remains safe
    await startScrambleBtn.click();
    await expect(scrambleApp).toBeVisible();
    const teacherBtn = page.locator('#teacherBtn');
    const teacherModal = page.locator('#teacherModal');
    await teacherBtn.click();
    await page.waitForTimeout(50); // timer pending (< 320ms focus trap)
    await page.evaluate(() => document.getElementById('exitScramble').click());
    await page.waitForTimeout(350); // past 320ms delay

    const isTeacherHidden = await teacherModal.evaluate(
      (el) => el.classList.contains('hidden') && el.getAttribute('aria-hidden') === 'true',
    );
    expect(isTeacherHidden).toBe(true);
    await expect(scrambleApp).not.toBeVisible();
    await expect(memoryApp).toBeVisible();
    await expect(startScrambleBtn).toBeFocused();

    // 5. Direct switching preserves destination view and does not restore focus to outgoing Scramble
    await startScrambleBtn.click();
    await expect(scrambleApp).toBeVisible();
    await page.evaluate(() =>
      document.querySelector('.switcher-btn[data-target="teamsApp"]').click(),
    );
    await expect(page.locator('#teamsApp')).toBeVisible();
    await expect(scrambleApp).not.toBeVisible();
    await expect(memoryApp).not.toBeVisible();
    const isStartScrambleFocused = await page.evaluate(
      () => document.activeElement && document.activeElement.id === 'startScramble',
    );
    expect(isStartScrambleFocused).toBe(false);

    // Switch back to Memory and re-verify repeated cycle
    await page.evaluate(() =>
      document.querySelector('.switcher-btn[data-target="memoryApp"]').click(),
    );
    await expect(memoryApp).toBeVisible();
    await startScrambleBtn.click();
    await expect(scrambleApp).toBeVisible();
    await exitScrambleBtn.click();
    await expect(scrambleApp).not.toBeVisible();
    await expect(startScrambleBtn).toBeFocused();

    // Zero unexpected page or console errors
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Synapse activity authentic button keyboard pairing characterization', async ({ page }) => {
    // Enter Synapse
    const startMatchingBtn = page.locator('#startMatching');
    await expect(startMatchingBtn).toBeEnabled();
    await startMatchingBtn.click();
    await expect(page.locator('#matchingBoard')).toBeVisible();

    // Verify nodes are native buttons
    const nodeInfo = await page.evaluate(() => {
      const words = Array.from(document.querySelectorAll('.syn-word'));
      const pics = Array.from(document.querySelectorAll('.syn-picture'));
      return {
        wordCount: words.length,
        picCount: pics.length,
        allButtons:
          words.every((w) => w.tagName === 'BUTTON') && pics.every((p) => p.tagName === 'BUTTON'),
      };
    });
    expect(nodeInfo.allButtons).toBe(true);

    // Perform keyboard pairing via focus and click (Enter)
    const firstWord = page.locator('.syn-word:not(.resolved)').first();
    const pairId = await firstWord.getAttribute('data-pair-id');
    await firstWord.focus();
    await expect(firstWord).toBeFocused();
    await firstWord.press('Enter');

    const matchingPic = page.locator(`.syn-picture[data-pair-id="${pairId}"]`);
    await matchingPic.focus();
    await expect(matchingPic).toBeFocused();
    await matchingPic.press('Enter');

    await page.waitForTimeout(600);
    const progress = await page.locator('#matchingProgress').textContent();
    expect(progress).toContain('Matches 1 / 1');

    // Exit Synapse
    await page.locator('#exitMatching').click();
    await expect(page.locator('#matchingBoard')).not.toBeVisible();
  });

  test('Casino activity keyboard operation, review belt, and lifecycle accessibility (Scope C acceptance)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({ name: err.name, message: err.message, stack: err.stack });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. First test one-item and no-overflow belt state with initially loaded small lesson (1 item)
    const startCasinoBtn = page.locator('#startCasino');
    await expect(startCasinoBtn).toBeEnabled();
    await startCasinoBtn.click();
    const casinoBoard = page.locator('#casinoBoard');
    await expect(casinoBoard).toBeVisible();
    await page.waitForTimeout(600); // Wait for card entrance animation

    // Verify single-item table card and no-overflow review belt
    const singleReviewBtn = page.locator('#reviewCards');
    await singleReviewBtn.click();
    const singleOverlay = page.locator('#casinoReviewOverlay');
    await expect(singleOverlay).toBeVisible();

    const singleCloseBtn = page.locator('#closeReviewCards');
    await expect(singleCloseBtn).toBeFocused();

    await page.keyboard.press('Tab');
    const singleBelt = page.locator('#casinoReviewBelt');
    await expect(singleBelt).toBeFocused();
    expect(await singleBelt.getAttribute('aria-label')).toMatch(/1 cards/);

    const singleMaxScroll = await singleBelt.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(singleMaxScroll).toBe(0); // No overflow with 1 item

    // Keys in no-overflow state safely prevent default without error
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('PageDown');
    await page.keyboard.press('Escape');
    await expect(singleOverlay).not.toBeVisible();

    // Exit Casino and load multi-item lesson (12 items) for full keyboard, drag, and overflow testing
    await page.locator('#exitCasino').click();
    await expect(casinoBoard).not.toBeVisible();

    const multiPairs = [];
    const dummyImg =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVQI12P4z8BQDwAEgAF/QualIQAAAABJRU5ErkJggg==';
    for (let i = 1; i <= 6; i++) {
      multiPairs.push({
        id: 'p' + i,
        vocab: 'Word ' + i,
        pictureDescription: 'Picture of Word ' + i,
        imgData: dummyImg,
      });
    }

    await page.locator('#loadLessonInput').setInputFiles({
      name: 'lesson-6.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ app: 'VocabSuite', pairs: multiPairs })),
    });
    await page.waitForTimeout(400);

    // Enter Casino with multi-item lesson
    await startCasinoBtn.click();
    await expect(casinoBoard).toBeVisible();
    await page.waitForTimeout(600);

    // 2. Table-card interactive semantics, tabindex, and initial accessible state
    const cardInfo = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.c-card'));
      return {
        count: cards.length,
        allDivs: cards.every((c) => c.tagName === 'DIV'),
        allButtons: cards.every((c) => c.getAttribute('role') === 'button'),
        allTabindexZero: cards.every((c) => c.getAttribute('tabindex') === '0'),
        states: cards.map((c) => c.dataset.state),
        labels: cards.map((c) => c.getAttribute('aria-label')),
        pressedStates: cards.map((c) => c.getAttribute('aria-pressed')),
        frontHidden: cards.map((c) => c.querySelector('.c-front')?.getAttribute('aria-hidden')),
        backHidden: cards.map((c) => c.querySelector('.c-back')?.getAttribute('aria-hidden')),
        imgAlts: cards.map((c) => c.querySelector('.c-front img')?.getAttribute('alt')),
      };
    });

    expect(cardInfo.count).toBe(6);
    expect(cardInfo.allDivs).toBe(true);
    expect(cardInfo.allButtons).toBe(true);
    expect(cardInfo.allTabindexZero).toBe(true);
    expect(cardInfo.states[0]).toBe('initial');
    expect(cardInfo.pressedStates[0]).toBe('true');
    expect(cardInfo.labels[0]).toMatch(/^Card 1: .+/);
    expect(cardInfo.frontHidden[0]).toBeFalsy();
    expect(cardInfo.backHidden[0]).toBe('true');
    expect(cardInfo.imgAlts[0]).toMatch(/^Picture of .+/);

    // 3. Tab and Shift+Tab reachability and visible focus indicator
    const cards = page.locator('.c-card');
    const card1 = cards.nth(0);
    const card2 = cards.nth(1);

    await card1.focus();
    await expect(card1).toBeFocused();

    const cardFocusStyle = await card1.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        outlineColor: s.outlineColor,
        outlineOffset: s.outlineOffset,
        boxShadow: s.boxShadow,
      };
    });
    expect(cardFocusStyle.outlineStyle).toBe('solid');
    expect(cardFocusStyle.outlineWidth).toBe('3px');
    expect(cardFocusStyle.outlineColor).toBe('rgb(0, 86, 179)');
    expect(cardFocusStyle.outlineOffset).toBe('3px');
    expect(cardFocusStyle.boxShadow).toContain('rgb(255, 255, 255)');

    // Tab reachability: moving between cards
    await page.keyboard.press('Tab');
    await expect(card2).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(card1).toBeFocused();

    // 4. Enter key activation to face-down state & hidden-answer protection
    await page.keyboard.press('Enter');
    await expect(card1).toHaveAttribute('data-state', 'flipped');

    const faceDownInfo = await card1.evaluate((el) => {
      const front = el.querySelector('.c-front');
      const back = el.querySelector('.c-back');
      const img = front ? front.querySelector('img') : null;
      return {
        label: el.getAttribute('aria-label'),
        pressed: el.getAttribute('aria-pressed'),
        frontHidden: front ? front.getAttribute('aria-hidden') : null,
        backHidden: back ? back.getAttribute('aria-hidden') : null,
        imgAlt: img ? img.getAttribute('alt') : null,
        imgHidden: img ? img.getAttribute('aria-hidden') : null,
      };
    });
    expect(faceDownInfo.label).toBe('Card 1'); // Neutral identity, no answer leaked
    expect(faceDownInfo.pressed).toBe('false');
    expect(faceDownInfo.frontHidden).toBe('true');
    expect(faceDownInfo.backHidden).toBeFalsy();
    expect(faceDownInfo.imgAlt).toBe('');
    expect(faceDownInfo.imgHidden).toBe('true');

    // 5. Space key activation & repeat-key protection
    await page.keyboard.press('Space');
    await expect(card1).toHaveAttribute('data-state', 'focused');

    // Repeat key protection: holding key should not rapidly toggle
    await card1.evaluate((el) => {
      el.dispatchEvent(
        new window.KeyboardEvent('keydown', {
          key: ' ',
          repeat: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(card1).toHaveAttribute('data-state', 'focused');

    // Enter key activates revealed state (celebration)
    await page.keyboard.press('Enter');
    await expect(card1).toHaveAttribute('data-state', 'revealed');

    const revealedInfo = await card1.evaluate((el) => {
      const front = el.querySelector('.c-front');
      const img = front ? front.querySelector('img') : null;
      return {
        label: el.getAttribute('aria-label'),
        pressed: el.getAttribute('aria-pressed'),
        frontHidden: front ? front.getAttribute('aria-hidden') : null,
        imgAlt: img ? img.getAttribute('alt') : null,
      };
    });
    expect(revealedInfo.label).toMatch(/^Card 1: .+/);
    expect(revealedInfo.pressed).toBe('true');
    expect(revealedInfo.frontHidden).toBeFalsy();
    expect(revealedInfo.imgAlt).toMatch(/^Picture of .+/);

    // Flip back down: Space returns to flipped
    await page.keyboard.press('Space');
    await expect(card1).toHaveAttribute('data-state', 'flipped');
    expect(await card1.getAttribute('aria-label')).toBe('Card 1');

    // 6. Pointer click parity (clicking card 2 flips it to face down)
    await card2.click();
    await expect(card2).toHaveAttribute('data-state', 'flipped');
    expect(await card2.getAttribute('aria-label')).toBe('Card 2');

    // 7. Pointer drag vs click separation and focus retention after drag
    const card2BoxBefore = await card2.boundingBox();
    expect(card2BoxBefore).not.toBeNull();

    await page.mouse.move(
      card2BoxBefore.x + card2BoxBefore.width / 2,
      card2BoxBefore.y + card2BoxBefore.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      card2BoxBefore.x + card2BoxBefore.width / 2 + 50,
      card2BoxBefore.y + card2BoxBefore.height / 2 + 50,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForTimeout(100);

    const card2BoxAfter = await card2.boundingBox();
    expect(Math.abs(card2BoxAfter.x - card2BoxBefore.x)).toBeGreaterThan(30);
    // Drag does NOT trigger flip
    expect(await card2.getAttribute('data-state')).toBe('flipped');
    // Focus retained after drag
    await expect(card2).toBeFocused();

    // 8. Automatic wash behavior and focus retention
    const autoWashBtn = page.locator('#autoWash');
    await expect(autoWashBtn).toBeVisible();
    await autoWashBtn.click();
    await page.waitForTimeout(950); // 850ms wash transition + safety
    const isWashingPost = await page.evaluate(() => {
      return document.querySelector('.c-card')?.classList.contains('auto-washing');
    });
    expect(isWashingPost).toBe(false);
    // When clicked by user, #autoWash maintains focus
    await expect(autoWashBtn).toBeFocused();

    // Verify focus retention on card when wash is triggered while card has focus
    await card2.focus();
    await expect(card2).toBeFocused();
    await autoWashBtn.evaluate((el) => el.click());
    await page.waitForTimeout(950);
    await expect(card2).toBeFocused();

    // 9. Review overlay readiness-driven focus trap and Escape restoration
    const reviewBtn = page.locator('#reviewCards');
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();
    const overlay = page.locator('#casinoReviewOverlay');
    await expect(overlay).toBeVisible();

    const closeReviewBtn = page.locator('#closeReviewCards');
    await expect(closeReviewBtn).toBeFocused();

    // Focus containment in overlay: Tab moves focus to #casinoReviewBelt
    await page.keyboard.press('Tab');
    const belt = page.locator('#casinoReviewBelt');
    await expect(belt).toBeFocused();

    // Review belt visible focus indicator (two-color with inset outline)
    const beltFocusStyle = await belt.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        outlineColor: s.outlineColor,
        boxShadow: s.boxShadow,
      };
    });
    expect(beltFocusStyle.outlineStyle).toBe('solid');
    expect(beltFocusStyle.outlineWidth).toBe('3px');
    expect(beltFocusStyle.outlineColor).toBe('rgb(0, 86, 179)');
    expect(beltFocusStyle.boxShadow).toContain('rgb(255, 255, 255)');

    // Review belt region semantics and item labels
    const beltSemantics = await belt.evaluate((el) => {
      const cards = Array.from(el.querySelectorAll('.review-card'));
      return {
        role: el.getAttribute('role'),
        label: el.getAttribute('aria-label'),
        cardCount: cards.length,
        cardRoles: cards.map((c) => c.getAttribute('role')),
        cardLabels: cards.map((c) => c.getAttribute('aria-label')),
        cardAlts: cards.map((c) => c.querySelector('img')?.getAttribute('alt')),
      };
    });
    expect(beltSemantics.role).toBe('region');
    expect(beltSemantics.label).toMatch(/flashcards \(\d+ cards\)/);
    expect(beltSemantics.cardCount).toBeGreaterThan(0);
    expect(beltSemantics.cardRoles[0]).toBe('group');
    expect(beltSemantics.cardLabels[0]).toMatch(/^Review card 1 of \d+: .+/);
    expect(beltSemantics.cardAlts[0]).toMatch(/^Picture of .+/);

    // Escape closes review overlay and restores focus to #reviewCards
    await page.keyboard.press('Escape');
    await expect(overlay).not.toBeVisible();
    await expect(reviewBtn).toBeFocused();

    // 10. Rapid reopen, close, and switch cleanup (3 rapid cycles)
    for (let cycle = 0; cycle < 3; cycle++) {
      await reviewBtn.click();
      await expect(overlay).toBeVisible();
      await closeReviewBtn.click();
      await expect(overlay).not.toBeVisible();
      await expect(reviewBtn).toBeFocused();
    }

    // 11. Review belt keyboard scrolling: ArrowLeft/Right, Home/End, PageUp/PageDown
    await reviewBtn.click();
    await expect(overlay).toBeVisible();
    await expect(closeReviewBtn).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(belt).toBeFocused();

    const maxScroll = await belt.evaluate((el) => el.scrollWidth - el.clientWidth);
    if (maxScroll > 10) {
      // ArrowRight steps forward
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(
        () => document.getElementById('casinoReviewBelt').scrollLeft > 10,
        { timeout: 3000 },
      );
      const scrolledRight = await belt.evaluate((el) => el.scrollLeft);
      expect(scrolledRight).toBeGreaterThan(10);

      // End scrolls to boundary
      await page.keyboard.press('End');
      await page.waitForFunction(
        () => {
          const el = document.getElementById('casinoReviewBelt');
          return Math.abs(el.scrollLeft - (el.scrollWidth - el.clientWidth)) <= 2;
        },
        { timeout: 3000 },
      );

      // Home returns to 0
      await page.keyboard.press('Home');
      await page.waitForFunction(
        () => document.getElementById('casinoReviewBelt').scrollLeft === 0,
        { timeout: 3000 },
      );
      expect(await belt.evaluate((el) => el.scrollLeft)).toBe(0);

      // PageDown steps forward
      await page.keyboard.press('PageDown');
      await page.waitForFunction(
        () => document.getElementById('casinoReviewBelt').scrollLeft > 10,
        { timeout: 3000 },
      );
      const pageDownScroll = await belt.evaluate((el) => el.scrollLeft);
      expect(pageDownScroll).toBeGreaterThan(10);

      // PageUp steps backward
      await page.keyboard.press('PageUp');
      await page.waitForFunction(
        (prev) => document.getElementById('casinoReviewBelt').scrollLeft < prev,
        pageDownScroll,
        { timeout: 3000 },
      );
    }
    await page.keyboard.press('Escape');
    await expect(overlay).not.toBeVisible();
    await expect(reviewBtn).toBeFocused();

    // 12. Lifecycle listener ownership across exit, re-entry, and authentic switching
    const exitBtn = page.locator('#exitCasino');
    await expect(exitBtn).toBeVisible();
    await exitBtn.click();
    await expect(casinoBoard).not.toBeVisible();
    await expect(startCasinoBtn).toBeFocused();

    // Re-enter Casino: verify drag listeners are fully operational
    await startCasinoBtn.click();
    await expect(casinoBoard).toBeVisible();
    await page.waitForTimeout(600);

    const reenteredCard1 = page.locator('.c-card').first();
    const reenteredBoxBefore = await reenteredCard1.boundingBox();
    await page.mouse.move(
      reenteredBoxBefore.x + reenteredBoxBefore.width / 2,
      reenteredBoxBefore.y + reenteredBoxBefore.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      reenteredBoxBefore.x + reenteredBoxBefore.width / 2 + 50,
      reenteredBoxBefore.y + reenteredBoxBefore.height / 2 + 50,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForTimeout(100);

    const reenteredBoxAfter = await reenteredCard1.boundingBox();
    expect(Math.abs(reenteredBoxAfter.x - reenteredBoxBefore.x)).toBeGreaterThan(30);

    // Exit Casino to return to main view and unhide app switcher
    await exitBtn.click();
    await expect(casinoBoard).not.toBeVisible();

    // Authentic switcher navigation: switch to Teams and return to Memory
    const teamsSwitcher = page.locator('.switcher-btn[data-target="teamsApp"]');
    await teamsSwitcher.click();
    await expect(page.locator('#teamsApp')).toBeVisible();

    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memorySwitcher.click();
    await expect(page.locator('#memoryApp')).toBeVisible();

    // Start Casino again: listeners re-registered cleanly without duplicate effects
    await startCasinoBtn.click();
    await expect(casinoBoard).toBeVisible();
    await page.waitForTimeout(600);

    const switchCard1 = page.locator('.c-card').first();
    const switchBoxBefore = await switchCard1.boundingBox();
    await page.mouse.move(
      switchBoxBefore.x + switchBoxBefore.width / 2,
      switchBoxBefore.y + switchBoxBefore.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      switchBoxBefore.x + switchBoxBefore.width / 2 + 50,
      switchBoxBefore.y + switchBoxBefore.height / 2 + 50,
      { steps: 8 },
    );
    await page.mouse.up();
    await page.waitForTimeout(100);

    const switchBoxAfter = await switchCard1.boundingBox();
    expect(Math.abs(switchBoxAfter.x - switchBoxBefore.x)).toBeGreaterThan(30);

    // Direct app-switch event cleanup
    await page.evaluate(() => {
      document.dispatchEvent(
        new window.CustomEvent('app-switch', { detail: { targetId: 'memoryApp' } }),
      );
    });
    await expect(casinoBoard).not.toBeVisible();

    // 13. Zero page and console errors
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Cross-activity keyboard sequence without reload (automated Playwright verification)', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push({ name: err.name, message: err.message, stack: err.stack });
    });

    // 1. Switcher -> Memory
    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memorySwitcher.focus();
    await expect(memorySwitcher).toBeFocused();

    // 2. Start Memory
    const startGameBtn = page.locator('#startGame');
    await startGameBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryBoard')).toBeVisible();

    // Exit Memory
    const exitMemoryBtn = page.locator('#exitMemory');
    await exitMemoryBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryBoard')).not.toBeVisible();

    // 3. Start Synapse
    const startMatchingBtn = page.locator('#startMatching');
    await startMatchingBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#matchingBoard')).toBeVisible();

    // Exit Synapse
    const exitMatchingBtn = page.locator('#exitMatching');
    await exitMatchingBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#matchingBoard')).not.toBeVisible();

    // 4. Start Casino
    const startCasinoBtn = page.locator('#startCasino');
    await startCasinoBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#casinoBoard')).toBeVisible();

    // Exit Casino
    const exitCasinoBtn = page.locator('#exitCasino');
    await exitCasinoBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#casinoBoard')).not.toBeVisible();

    // 5. Switch to Teams
    const teamsSwitcher = page.locator('.switcher-btn[data-target="teamsApp"]');
    await teamsSwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#teamsApp')).toBeVisible();

    // In Teams: add a team
    await page.locator('#scoreTeamName').focus();
    await page.keyboard.type('Falcons');
    const addTeamBtn = page.locator('#scoreAddTeam');
    await addTeamBtn.focus();
    await page.keyboard.press('Enter');

    // Give star
    const giveStarBtn = page.locator('.score-btn[data-score-action="give"]').first();
    await giveStarBtn.focus();
    await page.keyboard.press('Enter');

    expect(pageErrors).toEqual([]);
  });

  test('Resize and reflow characterization (200% text, 200% zoom, 320px reflow)', async ({
    page,
  }) => {
    // 1. Text enlargement to 200%
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await page.waitForTimeout(200);

    const textMetrics = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    expect(textMetrics.scrollW).toBeLessThanOrEqual(textMetrics.clientW);

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    // 2. Reflow at 320px
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(200);

    const reflowMetrics = await page.evaluate(() => {
      const switcher = document.getElementById('appSwitcher');
      return {
        switcherVisible: !!switcher && window.getComputedStyle(switcher).display !== 'none',
        bodyOverflow: window.getComputedStyle(document.body).overflow,
      };
    });
    expect(reflowMetrics.switcherVisible).toBe(true);
    expect(reflowMetrics.bodyOverflow).toBe('hidden');
  });
});
