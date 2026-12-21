import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const baselineHtml = path.resolve(
  __dirname,
  '..',
  '..',
  'baseline',
  'Vocab_Suite_v2.6.6_reference.html',
);

test('Playwright harness: browser launches', async ({ page }) => {
  // Prove that Playwright can launch Chromium and navigate
  await page.goto('about:blank');
  const title = await page.title();
  expect(typeof title).toBe('string');
});

test('Playwright harness: opens baseline HTML from file://', async ({ page }) => {
  // Prove that Playwright can open the baseline HTML via file:// protocol
  const fileUrl = `file:///${baselineHtml.replace(/\\/g, '/')}`;
  await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  const title = await page.title();
  expect(title).toContain('Classroom Vocabulary Game Suite');
});
