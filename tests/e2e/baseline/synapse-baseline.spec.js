import { test, expect } from '@playwright/test';
import path from 'path';
import { BASELINE_VIEWPORT, FIXTURES_DIR, openBaseline } from './helpers.js';

test.use({ viewport: BASELINE_VIEWPORT });

async function loadLessonAndStartSynapse(page) {
  const fixture = path.join(FIXTURES_DIR, 'lesson-v2.6.6-multi-round.json');
  await page.locator('#loadLessonInput').setInputFiles(fixture);
  await page.waitForTimeout(1000);

  const synapseBtn = page.locator('#startMatching');
  await expect(synapseBtn).not.toBeDisabled({ timeout: 3000 });
  await synapseBtn.click();
  await page.waitForTimeout(1500);
}

test.describe('Synapse Match Baseline Characterization', () => {

  // 1. opening Synapse
  test('1. opening Synapse', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();
  });

  // 2. initial nodes rendered
  test('2. initial nodes rendered', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    const pictureNodes = page.locator('.syn-node.syn-picture');
    const vocabNodes = page.locator('.syn-node.syn-word');
    expect(await pictureNodes.count()).toBeGreaterThan(0);
    expect(await vocabNodes.count()).toBeGreaterThan(0);
  });

  // 3. one correct pair
  test('3. one correct pair', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    const pairId = await page.evaluate(() => {
      const pic = document.querySelector('.syn-node.syn-picture');
      return pic ? pic.dataset.pairId : null;
    });
    if (pairId) {
      const picLocator = page.locator(`.syn-node.syn-picture[data-pair-id="${pairId}"]`);
      const wordLocator = page.locator(`.syn-node.syn-word[data-pair-id="${pairId}"]`);
      await wordLocator.click();
      await page.waitForTimeout(300);
      await picLocator.click();
      await expect(picLocator).toHaveClass(/resolved/);
      await expect(wordLocator).toHaveClass(/resolved/);
    }
  });

  // 4. permanent path count increase
  test('4. permanent path count increase', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    
    const pathCountBefore = await page.locator('.syn-complete-path').count();
    
    const pairId = await page.evaluate(() => {
      const pic = document.querySelector('.syn-node.syn-picture');
      return pic ? pic.dataset.pairId : null;
    });
    if (pairId) {
      const picLocator = page.locator(`.syn-node.syn-picture[data-pair-id="${pairId}"]`);
      const wordLocator = page.locator(`.syn-node.syn-word[data-pair-id="${pairId}"]`);
      await wordLocator.click();
      await page.waitForTimeout(300);
      await picLocator.click();
      
      await page.waitForSelector('.syn-complete-path', { state: 'attached' });
      await page.waitForTimeout(1000);
      const pathCountAfter = await page.locator('.syn-complete-path').count();
      expect(pathCountAfter).toBeGreaterThan(pathCountBefore);
    }
  });

  // 5. wrong-match feedback
  test('5. wrong-match feedback', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    
    // find two mismatching nodes
    const pairIdPic = await page.evaluate(() => {
      const pic = document.querySelector('.syn-node.syn-picture');
      return pic ? pic.dataset.pairId : null;
    });
    const pairIdWord = await page.evaluate((pairIdPic) => {
      const words = Array.from(document.querySelectorAll('.syn-node.syn-word'));
      const wrongWord = words.find(w => w.dataset.pairId !== pairIdPic);
      return wrongWord ? wrongWord.dataset.pairId : null;
    }, pairIdPic);
    
    if (pairIdPic && pairIdWord) {
      const picLocator = page.locator(`.syn-node.syn-picture[data-pair-id="${pairIdPic}"]`);
      const wordLocator = page.locator(`.syn-node.syn-word[data-pair-id="${pairIdWord}"]`);
      await wordLocator.click();
      await page.waitForTimeout(300);
      await picLocator.click();
      
      // application should apply a feedback class like "error" or similar (transient)
      // wait for transient path to disappear naturally indicating resolution
      await expect(page.locator('#matchingDragPath')).toBeHidden({ timeout: 3000 });
      // nodes should not be resolved
      await expect(picLocator).not.toHaveClass(/resolved/);
      await expect(wordLocator).not.toHaveClass(/resolved/);
    }
  });

  // 6. responsive layout
  test('6. responsive layout', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(1000);
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();
  });

  // 7. reduced-motion state
  test('7. reduced-motion state', async ({ page }) => {
    // Already set in config globally, just verify board works with reduced motion
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();
  });

  // 8. exit
  test('8. exit', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);
    const memoryApp = page.locator('#memoryApp');
    await expect(memoryApp).toBeVisible();
  });

  // 9. re-entry
  test('9. re-entry', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);
    await page.locator('#startMatching').click();
    await page.waitForTimeout(1500);
    const matchingBoard = page.locator('#matchingBoard');
    await expect(matchingBoard).toBeVisible();
  });

  // 10. no duplicate #matchingBoard root
  test('10. no duplicate #matchingBoard root', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);
    await page.locator('#startMatching').click();
    await page.waitForTimeout(1500);
    const matchingBoards = page.locator('#matchingBoard');
    expect(await matchingBoards.count()).toBe(1);
  });

  // 11. no duplicate permanent/transient SVG layers
  test('11. no duplicate permanent/transient SVG layers', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    // Find all SVG container layers
    const svgLayers = await page.locator('#matchingBoard > svg').count();
    expect(svgLayers).toBe(2);
  });

  // 12. no lingering transient path after exit
  test('12. no lingering transient path after exit', async ({ page }) => {
    await openBaseline(page);
    await loadLessonAndStartSynapse(page);
    
    // click one node to create an active transient state
    const picNodes = page.locator('.syn-node.syn-picture');
    if (await picNodes.count() > 0) {
      await picNodes.nth(0).click();
      await page.waitForTimeout(300);
    }
    
    await page.locator('#exitMatching').click();
    await page.waitForTimeout(500);
    
    await expect(page.locator('#matchingDragPath')).toBeHidden();
    await expect(page.locator('#matchingHintPath')).toBeHidden();
  });

});
