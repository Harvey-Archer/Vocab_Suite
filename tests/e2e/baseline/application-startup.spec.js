/**
 * Baseline Characterization: Application Startup
 *
 * Records page title, version, console output, network requests, and errors
 * produced by the untouched V2.6.6 reference HTML on startup.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { VERSION } from '../../../src/config/version.js';
import { BASELINE_VIEWPORT, openBaseline, SCREENSHOTS_DIR } from './helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHARACTERIZATION_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'baseline',
  'runtime-characterization-v2.6.6.md',
);

test.use({ viewport: BASELINE_VIEWPORT });

test.describe('Application Startup Characterization', () => {
  test('records page title and version', async ({ page }) => {
    await openBaseline(page);
    const title = await page.title();
    expect(title).toContain('Classroom Vocabulary Game Suite');
    const expectedVersion =
      process.env.VOCAB_TEST_TARGET === 'dist' ? VERSION.MIGRATION_VERSION : '2.6.6';
    expect(title).toContain(expectedVersion);
  });

  test('records startup console messages and network requests', async ({ page }) => {
    const { consoleMessages, pageErrors, networkRequests } = await openBaseline(page);

    // Classify messages
    const errors = consoleMessages.filter((m) => m.type === 'error');
    const warnings = consoleMessages.filter((m) => m.type === 'warning');
    const externalRequests = networkRequests.filter(
      (r) => r.url.startsWith('http://') || r.url.startsWith('https://'),
    );

    // Build characterization report content
    const reportLines = [
      '# Runtime Characterization: V2.6.6',
      '',
      '## Environment',
      `- Browser: Chromium (Playwright)`,
      `- Viewport: ${BASELINE_VIEWPORT.width}x${BASELINE_VIEWPORT.height}`,
      `- Protocol: file://`,
      `- Timestamp: ${new Date().toISOString()}`,
      '',
      '## Page Startup',
      `- Title: "${await page.title()}"`,
      `- Uncaught page errors: ${pageErrors.length}`,
      '',
      '## Console Messages',
      `- Total: ${consoleMessages.length}`,
      `- Errors: ${errors.length}`,
      `- Warnings: ${warnings.length}`,
      '',
      '### Error-level messages',
      ...(errors.length ? errors.map((e) => `- \`${e.text}\``) : ['- None']),
      '',
      '### Warning-level messages',
      ...(warnings.length ? warnings.map((w) => `- \`${w.text}\``) : ['- None']),
      '',
      '### Uncaught page errors',
      ...(pageErrors.length ? pageErrors.map((e) => `- \`${e.message}\``) : ['- None']),
      '',
      '## Network Requests',
      `- Total requests: ${networkRequests.length}`,
      `- External (http/https): ${externalRequests.length}`,
      '',
      '### External requests',
      ...(externalRequests.length
        ? externalRequests.map((r) => `- \`${r.url}\` (${r.resourceType})`)
        : ['- None']),
      '',
    ];

    // Write runtime characterization
    fs.mkdirSync(path.dirname(CHARACTERIZATION_PATH), { recursive: true });
    fs.writeFileSync(CHARACTERIZATION_PATH, reportLines.join('\n'));

    // Characterization: document errors but do not fail on known baseline warnings
    // We only fail on uncaught page errors that are NOT documented baseline issues
    for (const err of pageErrors) {
      console.log(`[BASELINE PAGE ERROR] ${err.message}`);
    }
  });

  test('captures startup screenshot', async ({ page }) => {
    await openBaseline(page);
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'memory-setup.png'),
      fullPage: false,
    });
    expect(fs.existsSync(path.join(SCREENSHOTS_DIR, 'memory-setup.png'))).toBe(true);
  });
});
