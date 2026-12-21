const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HTML_PATH = process.argv[2] || path.resolve(__dirname, '../dist/index.html');

function computeHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex').toUpperCase();
}

function run() {
  if (!fs.existsSync(HTML_PATH)) {
    console.error('FAIL: dist HTML not found');
    process.exit(1);
  }

  const html = fs.readFileSync(HTML_PATH, 'utf8');

  const styleRegex = /(<style[^>]*>)([\s\S]*?)(<\/style>)/g;
  const blocks = [...html.matchAll(styleRegex)];

  if (blocks.length === 1) {
    console.log('Final boundary detected: 1 style bundle. No cascade ordering needed.');
    return;
  }
  if (blocks.length !== 2) {
    console.error(`FAIL: Expected exactly 2 style blocks, found ${blocks.length}`);
    process.exit(1);
  }

  let inlineBlockIndex = -1;
  let bundleBlockIndex = -1;

  for (let i = 0; i < blocks.length; i++) {
    const content = blocks[i][2];
    const isRetained = content.includes('/* --- Memory Game CSS --- */');
    // The extracted block has the Shared Core rules, we can look for something specific like the reset or custom properties.
    // E.g., the root variables or base styles.
    const isExtracted = content.includes('--bg-1:');

    if (isRetained && isExtracted) {
      console.error('FAIL: Sentinel for both blocks found in a single block.');
      process.exit(1);
    }

    if (isRetained) inlineBlockIndex = i;
    if (isExtracted) bundleBlockIndex = i;
  }

  if (inlineBlockIndex === -1 || bundleBlockIndex === -1) {
    console.error(
      'FAIL: Could not deterministically identify BOTH the inline and bundle style blocks using sentinels.',
    );
    process.exit(1);
  }

  if (bundleBlockIndex === 0 && inlineBlockIndex === 1) {
    console.log('Cascade order is already correct (Bundle -> Inline). No action needed.');
    return;
  }

  console.log('Inverted cascade detected. Reordering style blocks...');

  const block0 = blocks[0][0];
  const block1 = blocks[1][0];
  const block0Start = blocks[0].index;
  const block0End = block0Start + block0.length;
  const block1Start = blocks[1].index;
  const block1End = block1Start + block1.length;

  const prefix = html.substring(0, block0Start);
  const middle = html.substring(block0End, block1Start);
  const suffix = html.substring(block1End);

  const newHtml = prefix + block1 + middle + block0 + suffix;

  // Atomic Output
  const tempPath = HTML_PATH + '.tmp';
  try {
    fs.writeFileSync(tempPath, newHtml, 'utf8');

    // Validate temporary output
    const tempHtml = fs.readFileSync(tempPath, 'utf8');
    const tempBlocks = [...tempHtml.matchAll(styleRegex)];

    if (tempBlocks.length !== 2)
      throw new Error('Validation failed: Expected 2 style blocks after reorder.');

    const b0Content = tempBlocks[0][2];
    const b1Content = tempBlocks[1][2];

    if (!b0Content.includes('--bg-1:')) {
      throw new Error('Validation failed: First block is not the extracted bundle.');
    }
    if (!b1Content.includes('/* --- Memory Game CSS --- */')) {
      throw new Error('Validation failed: Second block is not the retained inline block.');
    }

    // Validation passed, replace original
    fs.copyFileSync(tempPath, HTML_PATH);

    const originalHash = computeHash(html);
    const newHash = computeHash(newHtml);
    console.log(`Cascade successfully repaired.`);
    console.log(`Original dist hash: ${originalHash}`);
    console.log(`Repaired dist hash: ${newHash}`);
  } catch (err) {
    console.error(`FAIL: ${err.message}`);
    process.exit(1);
  } finally {
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
  }
}

run();
