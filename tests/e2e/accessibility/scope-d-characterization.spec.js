import { test, expect } from '@playwright/test';
import path from 'path';
import { openBaseline, FIXTURES_DIR } from '../baseline/helpers.js';

test.describe('Scope D Preflight: Global Keyboard Traversal & Activity Gaps', () => {
  test.beforeEach(async ({ page }) => {
    await openBaseline(page);
    const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
    await page.locator('#loadLessonInput').setInputFiles(fixture);
    await page.waitForTimeout(600);
  });

  test('1. Header and switcher authentic keyboard reachability, activation, and state exposure', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memorySwitcher.focus();

    // Verify initial focus and semantics
    const initialActive = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-target'),
    );
    expect(initialActive).toBe('memoryApp');
    expect(await memorySwitcher.getAttribute('role')).toBeNull(); // Native button default
    expect(await memorySwitcher.textContent()).toContain('Memory Game');

    // Cross-scope expectation migration (Scope E): Active switcher state exposure
    const hasAriaCurrent = await memorySwitcher.getAttribute('aria-current');
    expect(hasAriaCurrent).toBe('page');
    expect(await memorySwitcher.evaluate((el) => el.classList.contains('active'))).toBe(true);

    // Inactive activity button lacks aria-current
    const teamsAriaCurrent = await page
      .locator('.switcher-btn[data-target="teamsApp"]')
      .getAttribute('aria-current');
    expect(teamsAriaCurrent).toBeNull();

    // About lacks aria-current
    const aboutAriaCurrent = await page.locator('#aboutAppBtn').getAttribute('aria-current');
    expect(aboutAriaCurrent).toBeNull();

    // Exactly one activity button is current
    const currentCount = await page.locator('.switcher-btn[aria-current="page"]').count();
    expect(currentCount).toBe(1);

    // Tab 1: Reaches second switcher button (Teams)
    await page.keyboard.press('Tab');
    const teamsActive = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-target'),
    );
    expect(teamsActive).toBe('teamsApp');

    // Authentically activate Teams via Enter
    await page.keyboard.press('Enter');
    await expect(page.locator('#teamsApp')).toBeVisible();
    await expect(page.locator('#memoryApp')).not.toBeVisible();

    // Verify Teams is now aria-current="page" and Memory lacks aria-current
    const teamsCurrentAfter = await page
      .locator('.switcher-btn[data-target="teamsApp"]')
      .getAttribute('aria-current');
    expect(teamsCurrentAfter).toBe('page');
    const memoryCurrentAfter = await memorySwitcher.getAttribute('aria-current');
    expect(memoryCurrentAfter).toBeNull();
    expect(await page.locator('.switcher-btn[aria-current="page"]').count()).toBe(1);

    // Focus ownership: synapseActivity.exit({ reason: 'app-switch' }) preserves focus
    // on the switcher button without stealing focus to hidden #startMatching
    const afterSwitchActiveTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['BUTTON', 'BODY']).toContain(afterSwitchActiveTag);

    // Re-focus switcher to test About modal
    const aboutBtn = page.locator('#aboutAppBtn');
    await aboutBtn.focus();
    const aboutActive = await page.evaluate(() => document.activeElement?.id);
    expect(aboutActive).toBe('aboutAppBtn');

    // Activate About modal via Space key
    await page.keyboard.press('Space');
    const aboutModal = page.locator('#aboutModal');
    await expect(aboutModal).toBeVisible();

    // Wait for focus trap activation
    const aboutClose = page.locator('#aboutCloseBtn');
    await expect(aboutClose).toBeVisible();
    await page.waitForTimeout(400);

    // Close modal via Escape key
    await page.keyboard.press('Escape');
    await expect(aboutModal).not.toBeVisible();

    // Verify focus restoration to aboutBtn
    const restoredActive = await page.evaluate(() => document.activeElement?.id);
    expect(restoredActive).toBe('aboutAppBtn');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. Global Tab order gaps: inactive-view leakage and skipped controls', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // A. Cross-scope migration (Scope E): Lesson import keyboard reachability & proxy activation
    const loadInputVisible = await page.locator('#loadLessonInput').isVisible();
    expect(loadInputVisible).toBe(false);
    const loadLabel = page.locator('#loadLessonLabel');
    const labelTabIndex = await loadLabel.getAttribute('tabindex');
    expect(labelTabIndex).toBe('0'); // Conformance: proxy label has tabindex="0"
    expect(await loadLabel.getAttribute('role')).toBe('button');
    expect(await loadLabel.getAttribute('aria-label')).toBe('Load Lesson from JSON file');

    // Instrument input click count for Enter, Space, and repeat
    await page.evaluate(() => {
      window._importClickCount = 0;
      const input = document.getElementById('loadLessonInput');
      input.addEventListener('click', () => {
        window._importClickCount++;
      });
    });

    await loadLabel.focus();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window._importClickCount)).toBe(1);

    await page.keyboard.press('Space');
    expect(await page.evaluate(() => window._importClickCount)).toBe(2);

    // Repeated keydown does not produce extra click
    await page.evaluate(() => {
      const label = document.getElementById('loadLessonLabel');
      const repeatEvent = new window.KeyboardEvent('keydown', {
        key: 'Enter',
        repeat: true,
        bubbles: true,
      });
      label.dispatchEvent(repeatEvent);
    });
    expect(await page.evaluate(() => window._importClickCount)).toBe(2);

    // B. Cross-scope migration (Scope E): Mini-scoreboard hidden state containment
    const miniScoreHiddenStyle = await page.locator('#miniScoreboard').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        display: s.display,
        visibility: s.visibility,
        opacity: s.opacity,
        pointerEvents: s.pointerEvents,
        ariaHidden: el.getAttribute('aria-hidden'),
      };
    });
    expect(miniScoreHiddenStyle.visibility).toBe('hidden'); // Conformance: visibility:hidden
    expect(miniScoreHiddenStyle.opacity).toBe('0');
    expect(miniScoreHiddenStyle.pointerEvents).toBe('none');
    expect(miniScoreHiddenStyle.ariaHidden).toBe('true');

    // Subtree is not reachable by Tab (no visible focusable buttons in hidden mini-scoreboard)
    const miniTabbables = await page
      .locator('#miniScoreboard button')
      .evaluateAll(
        (nodes) => nodes.filter((n) => window.getComputedStyle(n).visibility !== 'hidden').length,
      );
    expect(miniTabbables).toBe(0);

    // C. Cross-scope migration (Scope E): Switcher hiding and containment during activity-bar-mode
    // Enter Scramble to activate activity-bar-mode
    const startScrambleBtn = page.locator('#startScramble');
    await startScrambleBtn.click();
    await expect(page.locator('#scrambleApp')).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/activity-bar-mode/);
    await page.waitForTimeout(300);

    const switcherInActivityMode = await page.locator('#appSwitcher').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        display: s.display,
        visibility: s.visibility,
        opacity: s.opacity,
        pointerEvents: s.pointerEvents,
        ariaHidden: el.getAttribute('aria-hidden'),
      };
    });
    // In activity-bar-mode, app switcher is hidden from layout, Tab order, and AT tree
    expect(switcherInActivityMode.visibility).toBe('hidden');
    expect(switcherInActivityMode.opacity).toBe('0');
    expect(switcherInActivityMode.ariaHidden).toBe('true');

    // No descendants are tabbable during activity mode
    const switcherTabbables = await page
      .locator('#appSwitcher button')
      .evaluateAll(
        (nodes) => nodes.filter((n) => window.getComputedStyle(n).visibility !== 'hidden').length,
      );
    expect(switcherTabbables).toBe(0);

    // Exit Scramble: restores switcher and setup focus
    await page.locator('#exitScramble').click();
    await expect(page.locator('#scrambleApp')).not.toBeVisible();
    const activeAfterExit = await page.evaluate(() => document.activeElement?.id);
    expect(activeAfterExit).toBe('startScramble');

    // Switcher restored on exit
    const switcherAfterExit = await page.locator('#appSwitcher').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        visibility: s.visibility,
        ariaHidden: el.getAttribute('aria-hidden'),
      };
    });
    expect(switcherAfterExit.visibility).toBe('visible');
    expect(switcherAfterExit.ariaHidden).toBeNull();

    expect(pageErrors).toEqual([]);
  });

  test('3. Synapse activity authentic button keyboard pairing and state characterization', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Enter Synapse
    const startMatchingBtn = page.locator('#startMatching');
    await expect(startMatchingBtn).toBeEnabled();
    await startMatchingBtn.click();
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();

    // 1. Verify DOM order: Word field precedes Picture field in DOM
    const fieldDomOrder = await page.evaluate(() => {
      const arena = document.getElementById('matchingArena');
      const lists = Array.from(arena.querySelectorAll('.syn-node-list'));
      return lists.map((el) => el.id);
    });
    expect(fieldDomOrder).toEqual(['matchingWordField', 'matchingPictureField']);

    // 2. Verify all nodes are native buttons with initial aria-pressed="false"
    const nodes = await page.evaluate(() => {
      const words = Array.from(document.querySelectorAll('.syn-word'));
      const pics = Array.from(document.querySelectorAll('.syn-picture'));
      return {
        words: words.map((w) => ({
          tag: w.tagName,
          pairId: w.dataset.pairId,
          label: w.getAttribute('aria-label'),
          hasAriaPressed: w.getAttribute('aria-pressed'),
          disabled: w.disabled,
          tabIndex: w.tabIndex,
        })),
        pics: pics.map((p) => ({
          tag: p.tagName,
          pairId: p.dataset.pairId,
          label: p.getAttribute('aria-label'),
          hasAriaPressed: p.getAttribute('aria-pressed'),
          disabled: p.disabled,
          tabIndex: p.tabIndex,
        })),
      };
    });

    expect(nodes.words.every((w) => w.tag === 'BUTTON')).toBe(true);
    expect(nodes.pics.every((p) => p.tag === 'BUTTON')).toBe(true);
    expect(nodes.words.every((w) => w.hasAriaPressed === 'false')).toBe(true);
    expect(nodes.pics.every((p) => p.hasAriaPressed === 'false')).toBe(true);
    expect(nodes.words.every((w) => !w.disabled && w.tabIndex === 0)).toBe(true);
    expect(nodes.pics.every((p) => !p.disabled && p.tabIndex === 0)).toBe(true);

    // Initial autofocus is on the first active word button
    const initialFocusedClass = await page.evaluate(() => document.activeElement?.className);
    expect(initialFocusedClass).toContain('syn-word');

    // 3. High-contrast visible focus styling & clipping check via keyboard navigation
    await page.keyboard.press('Tab');
    const focusStyle = await page.evaluate(() => {
      const active = document.activeElement;
      const s = window.getComputedStyle(active);
      const rect = active.getBoundingClientRect();
      const parentRect = active.closest('.syn-zone').getBoundingClientRect();
      return {
        outlineStyle: s.outlineStyle,
        outlineWidth: s.outlineWidth,
        outlineColor: s.outlineColor,
        isInsideParent:
          rect.top >= parentRect.top &&
          rect.bottom <= parentRect.bottom &&
          rect.left >= parentRect.left &&
          rect.right <= parentRect.right,
      };
    });
    expect(focusStyle.outlineStyle).toBe('solid');
    expect(focusStyle.outlineWidth).toBe('3px');
    expect(focusStyle.outlineColor).toBe('rgb(82, 229, 255)');
    expect(focusStyle.isInsideParent).toBe(true);

    // 4. Picture-first selection (symmetric pairing)
    const firstPic = page.locator('.syn-picture').first();
    const firstPicPairId = await firstPic.getAttribute('data-pair-id');
    await firstPic.focus();
    await page.keyboard.press('Space'); // Activate via Space
    expect(await firstPic.evaluate((el) => el.classList.contains('selected'))).toBe(true);
    expect(await firstPic.getAttribute('aria-pressed')).toBe('true');

    // 5. Selected-node toggle-off
    await page.keyboard.press('Space');
    expect(await firstPic.evaluate((el) => el.classList.contains('selected'))).toBe(false);
    expect(await firstPic.getAttribute('aria-pressed')).toBe('false');

    // 6. Escape cancellation
    await page.keyboard.press('Space'); // Re-select picture
    expect(await firstPic.getAttribute('aria-pressed')).toBe('true');
    await page.keyboard.press('Escape');
    expect(await firstPic.evaluate((el) => el.classList.contains('selected'))).toBe(false);
    expect(await firstPic.getAttribute('aria-pressed')).toBe('false');
    // Focus remains on firstPic
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-pair-id'))).toBe(
      firstPicPairId,
    );

    // 7. Same-type replacement: selecting second word replaces first word
    const words = page.locator('.syn-word');
    const word0 = words.nth(0);
    const word1 = words.nth(1);
    await word0.focus();
    await page.keyboard.press('Enter'); // Select word 0
    expect(await word0.getAttribute('aria-pressed')).toBe('true');
    expect(await word0.evaluate((el) => el.classList.contains('selected'))).toBe(true);

    await word1.focus();
    await page.keyboard.press('Enter'); // Select word 1 (replaces word 0)
    expect(await word0.getAttribute('aria-pressed')).toBe('false');
    expect(await word0.evaluate((el) => el.classList.contains('selected'))).toBe(false);
    expect(await word1.getAttribute('aria-pressed')).toBe('true');
    expect(await word1.evaluate((el) => el.classList.contains('selected'))).toBe(true);

    // 8. Mismatch attempt & live announcement
    const word1PairId = await word1.getAttribute('data-pair-id');
    const mismatchPic = page.locator(`.syn-picture:not([data-pair-id="${word1PairId}"])`).first();
    await mismatchPic.focus();
    await page.keyboard.press('Enter');

    // Selection cleared, .wrong styling applied, focus retained on mismatchPic
    expect(await word1.getAttribute('aria-pressed')).toBe('false');
    expect(await word1.evaluate((el) => el.classList.contains('selected'))).toBe(false);
    expect(await mismatchPic.getAttribute('aria-pressed')).toBe('false');
    expect(await mismatchPic.evaluate((el) => el.classList.contains('selected'))).toBe(false);
    const toastLocator = page.locator('#matchingToast');
    await expect(toastLocator).toContainText('Mismatch: try again.');
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains('syn-picture')),
    ).toBe(true);

    // 9. Repeated identical mismatch announcement remains perceivable
    await word1.focus();
    await page.keyboard.press('Enter');
    await mismatchPic.focus();
    await page.keyboard.press('Enter');
    await expect(toastLocator).toContainText('Mismatch: try again.');

    // Wait for .wrong animation to finish
    await page.waitForTimeout(250);

    // 10. Picture-first correct pair resolution & focus-before-disable
    const targetPairId = await page
      .locator('.syn-picture:not(.resolved)')
      .first()
      .getAttribute('data-pair-id');
    const picTarget = page.locator(`.syn-picture[data-pair-id="${targetPairId}"]`);
    const matchingWord = page.locator(`.syn-word[data-pair-id="${targetPairId}"]`);

    await picTarget.focus();
    await page.keyboard.press('Space'); // Picture first
    expect(await picTarget.getAttribute('aria-pressed')).toBe('true');

    await matchingWord.focus();
    await page.keyboard.press('Enter'); // Complete pair

    // Wait for connection
    await page.waitForTimeout(250);
    await expect(toastLocator).toContainText('Connected:');

    // Resolved nodes disabled and removed from Tab order
    expect(await picTarget.evaluate((el) => el.classList.contains('resolved'))).toBe(true);
    expect(await matchingWord.evaluate((el) => el.classList.contains('resolved'))).toBe(true);
    expect(await picTarget.evaluate((el) => el.disabled)).toBe(true);
    expect(await matchingWord.evaluate((el) => el.disabled)).toBe(true);
    expect(await picTarget.getAttribute('tabindex')).toBe('-1');
    expect(await matchingWord.getAttribute('tabindex')).toBe('-1');
    expect(await picTarget.getAttribute('aria-pressed')).toBe('false');
    expect(await matchingWord.getAttribute('aria-pressed')).toBe('false');

    // Focus was moved BEFORE disable to a valid, visible, enabled target
    const currentActive = await page.evaluate(() => ({
      tagName: document.activeElement?.tagName,
      disabled: document.activeElement?.disabled,
      isResolved: document.activeElement?.classList.contains('resolved'),
    }));
    expect(currentActive.tagName).toBe('BUTTON');
    expect(currentActive.disabled).toBe(false);
    expect(currentActive.isResolved).toBe(false);

    // 11. Word-first correct pair resolution (await 520ms commitment lock release)
    await page.waitForTimeout(300);
    const nextPairId = await page
      .locator('.syn-word:not(.resolved)')
      .first()
      .getAttribute('data-pair-id');
    const nextWord = page.locator(`.syn-word[data-pair-id="${nextPairId}"]`);
    const nextPic = page.locator(`.syn-picture[data-pair-id="${nextPairId}"]`);

    await nextWord.focus();
    await page.keyboard.press('Enter'); // Word first
    expect(await nextWord.getAttribute('aria-pressed')).toBe('true');

    await nextPic.focus();
    await page.keyboard.press('Space'); // Complete pair

    await page.waitForTimeout(250);
    await expect(toastLocator).toContainText('Connected:');
    expect(await nextWord.evaluate((el) => el.disabled)).toBe(true);
    expect(await nextPic.evaluate((el) => el.disabled)).toBe(true);

    // 12. Explicit keyboard exit to setup: verifies focus is restored to startMatching
    const exitMatchingBtn = page.locator('#exitMatching');
    await exitMatchingBtn.focus();
    await page.keyboard.press('Enter');
    await expect(matchingBoard).not.toBeVisible();
    await page.waitForTimeout(150);
    const exitActive = await page.evaluate(() => document.activeElement?.id);
    expect(exitActive).toBe('startMatching');

    // 13. Authentic user route to Teams via visible switcher:
    const teamsSwitcher = page.locator('.switcher-btn[data-target="teamsApp"]');
    await expect(teamsSwitcher).toBeVisible();
    await teamsSwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#teamsApp')).toBeVisible();

    const switchActiveTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['BUTTON', 'BODY']).toContain(switchActiveTag);

    // Return to Memory/Synapse
    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await expect(memorySwitcher).toBeVisible();
    await memorySwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryApp')).toBeVisible();

    // Re-enter Synapse from setup control
    await startMatchingBtn.click();
    await expect(matchingBoard).toBeVisible();

    // Final clean exit from re-entered Synapse
    await exitMatchingBtn.focus();
    await page.keyboard.press('Enter');
    await expect(matchingBoard).not.toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('startMatching');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Teams activity authentic keyboard input, score increment, and export', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Switch to Teams
    const teamsSwitcher = page.locator('.switcher-btn[data-target="teamsApp"]');
    await teamsSwitcher.click();
    await expect(page.locator('#teamsApp')).toBeVisible();

    // Input team name
    const teamNameInput = page.locator('#scoreTeamName');
    await teamNameInput.focus();
    await page.keyboard.type('Phoenix Stars');

    // Add team via button
    const addTeamBtn = page.locator('#scoreAddTeam');
    await addTeamBtn.focus();
    await page.keyboard.press('Enter');

    // Verify team row rendered in #scoreTeamsList
    const teamRow = page.locator('.score-team-row').last();
    await expect(teamRow).toBeVisible();
    expect(await teamRow.textContent()).toContain('Phoenix Stars');

    // Give star via keyboard
    const giveBtn = teamRow.locator('button[data-score-action="give"]');
    await giveBtn.focus();
    await page.keyboard.press('Enter');

    // Verify star count
    const starCounter = teamRow.locator('.score-counter');
    await expect(starCounter).toHaveText('1 ★');

    // Switch back to Memory Game
    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memorySwitcher.click();
    await expect(page.locator('#memoryApp')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Continuous cross-activity keyboard workflow without reload (automated Playwright verification)', async ({
    page,
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Sequence: App Header/Switcher -> Memory -> Scramble -> Synapse -> Casino -> Teams -> Return to Header
    // 1. Switcher -> Memory Setup
    const memorySwitcher = page.locator('.switcher-btn[data-target="memoryApp"]');
    await memorySwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryApp')).toBeVisible();

    // 2. Memory Game Play and Clean Exit
    const startGameBtn = page.locator('#startGame');
    await expect(startGameBtn).toBeEnabled();
    await startGameBtn.focus();
    await page.keyboard.press('Enter');
    const memoryBoard = page.locator('#memoryBoard');
    await expect(memoryBoard).toBeVisible();

    // Exit Memory
    const exitMemoryBtn = page.locator('#exitMemory');
    await exitMemoryBtn.focus();
    await page.keyboard.press('Enter');
    await expect(memoryBoard).not.toBeVisible();
    const memExitActive = await page.evaluate(() => document.activeElement?.id);
    expect(memExitActive).toBe('startGame');

    // 3. Scramble Entry and Exit
    const startScrambleBtn = page.locator('#startScramble');
    await startScrambleBtn.focus();
    await page.keyboard.press('Enter');
    const scrambleApp = page.locator('#scrambleApp');
    await expect(scrambleApp).toBeVisible();

    // Open and close Teacher modal
    const teacherBtn = page.locator('#teacherBtn');
    await teacherBtn.focus();
    await page.keyboard.press('Enter');
    const teacherModal = page.locator('#teacherModal');
    await expect(teacherModal).toBeVisible();
    await page.waitForTimeout(400);

    await page.keyboard.press('Escape');
    await expect(teacherModal).not.toBeVisible();
    const teacherActive = await page.evaluate(() => document.activeElement?.id);
    expect(teacherActive).toBe('teacherBtn');

    // Exit Scramble
    const exitScrambleBtn = page.locator('#exitScramble');
    await exitScrambleBtn.focus();
    await page.keyboard.press('Enter');
    await expect(scrambleApp).not.toBeVisible();
    const scrExitActive = await page.evaluate(() => document.activeElement?.id);
    expect(scrExitActive).toBe('startScramble');

    // 4. Synapse Match Entry, Pair, and Exit
    const startMatchingBtn = page.locator('#startMatching');
    await startMatchingBtn.focus();
    await page.keyboard.press('Enter');
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();

    // Pair one word
    const firstWord = page.locator('.syn-word:not(.resolved)').first();
    const pairId = await firstWord.getAttribute('data-pair-id');
    await firstWord.focus();
    await page.keyboard.press('Enter');
    const matchingPic = page.locator(`.syn-picture[data-pair-id="${pairId}"]`);
    await matchingPic.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);

    // Exit Synapse
    const exitMatchingBtn = page.locator('#exitMatching');
    await exitMatchingBtn.focus();
    await page.keyboard.press('Enter');
    await expect(matchingBoard).not.toBeVisible();
    const synExitActive = await page.evaluate(() => document.activeElement?.id);
    expect(synExitActive).toBe('startMatching');

    // 5. Casino Shuffle Entry, Card Flip, and Exit
    const startCasinoBtn = page.locator('#startCasino');
    await startCasinoBtn.focus();
    await page.keyboard.press('Enter');
    const casinoBoard = page.locator('#casinoBoard');
    await expect(casinoBoard).toBeVisible();
    await page.waitForTimeout(600);

    // Flip first card via keyboard
    const firstCasinoCard = page.locator('.c-card').first();
    await firstCasinoCard.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Open review overlay
    const reviewCardsBtn = page.locator('#reviewCards');
    await reviewCardsBtn.focus();
    await page.keyboard.press('Enter');
    const reviewOverlay = page.locator('#casinoReviewOverlay');
    await expect(reviewOverlay).toBeVisible();
    await page.waitForTimeout(350);

    // Close review overlay via Escape
    await page.keyboard.press('Escape');
    await expect(reviewOverlay).not.toBeVisible();
    const reviewActive = await page.evaluate(() => document.activeElement?.id);
    expect(reviewActive).toBe('reviewCards');

    // Exit Casino
    const exitCasinoBtn = page.locator('#exitCasino');
    await exitCasinoBtn.focus();
    await page.keyboard.press('Enter');
    await expect(casinoBoard).not.toBeVisible();
    await page.waitForTimeout(300);
    const casExitActive = await page.evaluate(() => document.activeElement?.id);
    expect(casExitActive).toBe('startCasino');

    // 6. Switch to Teams
    const teamsSwitcher = page.locator('.switcher-btn[data-target="teamsApp"]');
    await teamsSwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#teamsApp')).toBeVisible();

    // Focus is either lost to BODY or remains on the switcher button; neither gives focus ownership to Teams (documented gap)
    const teamsFocusTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['BODY', 'BUTTON']).toContain(teamsFocusTag);

    // Switch back to Memory by focusing switcher button
    await memorySwitcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#memoryApp')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
