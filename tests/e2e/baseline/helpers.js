/**
 * Shared E2E test helpers for baseline characterization.
 *
 * All tests target the untouched baseline reference HTML via file:// protocol.
 */
import path from 'path';
import { fileURLToPath } from 'url';
import { VERSION } from '../../../src/config/version.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const target = process.env.VOCAB_TEST_TARGET || 'baseline';

let targetPath;
if (target === 'baseline') {
  targetPath = path.resolve(
    __dirname,
    '..',
    '..',
    '..',
    'baseline',
    'Vocab_Suite_v2.6.6_reference.html',
  );
  console.log(`[TEST TARGET] Using golden baseline: ${targetPath}`);
} else if (target === 'dist') {
  targetPath = path.resolve(
    __dirname,
    '..',
    '..',
    '..',
    'dist',
    `Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`,
  );
  console.log(`[TEST TARGET] Using generated build: ${targetPath}`);
} else {
  throw new Error(`Unknown VOCAB_TEST_TARGET: ${target}. Must be 'baseline' or 'dist'.`);
}

/** Absolute path to the reference HTML */
export const BASELINE_HTML_PATH = targetPath;

/** file:// URL for the HTML */
export const BASELINE_URL = `file:///${BASELINE_HTML_PATH.replace(/\\/g, '/')}`;

/** Absolute path to fixtures directory */
export const FIXTURES_DIR = path.resolve(__dirname, '..', '..', '..', 'baseline', 'fixtures');

/** Absolute path to screenshots output directory */
export const SCREENSHOTS_DIR = path.resolve(__dirname, '..', '..', '..', 'baseline', 'screenshots');

/** Viewport for baseline screenshots: 1366x768 */
export const BASELINE_VIEWPORT = { width: 1366, height: 768 };

/**
 * Opens the baseline application and waits for DOM ready.
 * Collects console messages and page errors for characterization.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {{ consoleMessages: Array, pageErrors: Array, networkRequests: Array }}
 */
export async function openBaseline(page) {
  const consoleMessages = [];
  const pageErrors = [];
  const networkRequests = [];

  page.on('console', (msg) => {
    consoleMessages.push({
      type: msg.type(),
      text: msg.text(),
      location: msg.location(),
    });
  });

  page.on('pageerror', (err) => {
    pageErrors.push({ message: err.message, stack: err.stack });
  });

  page.on('request', (req) => {
    networkRequests.push({ url: req.url(), resourceType: req.resourceType() });
  });

  await page.goto(BASELINE_URL, { waitUntil: 'domcontentloaded' });
  // Wait a moment for JS initialization
  await page.waitForTimeout(1500);

  return { consoleMessages, pageErrors, networkRequests };
}

/**
 * Clicks a switcher button to navigate to an activity.
 * @param {import('@playwright/test').Page} page
 * @param {string} label - Button text, e.g. 'Memory', 'Casino', etc.
 */
export async function switchToActivity(page, label) {
  const btn = page.locator('#appSwitcher .switcher-btn', { hasText: label });
  await btn.click();
  await page.waitForTimeout(500);
}
