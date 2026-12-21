/**
 * Checkpoint 4 Batch 1 CSS Extraction Script
 *
 * Reads src/index.html, extracts exactly the 59 approved rules from
 * CHECKPOINT4_BATCH1_RULE_MANIFEST.txt into separate CSS files,
 * and leaves all deferred rules inline.
 *
 * Created files:
 *   src/styles/base.css
 *   src/styles/app-switcher.css
 *   src/styles/shared-ui.css
 *   src/styles/utilities.css
 *
 * Modified files:
 *   src/index.html (removes extracted rules, adds <link> elements)
 */

const fs = require('fs');
const path = require('path');

const HTML_PATH = path.resolve(__dirname, '..', 'src', 'index.html');
const STYLES_DIR = path.resolve(__dirname, '..', 'src', 'styles');
const MANIFEST_PATH = path.resolve(
  __dirname,
  '..',
  'docs',
  'checkpoint-evidence',
  'checkpoint-04',
  'CHECKPOINT4_BATCH1_RULE_MANIFEST.txt',
);

// Parse manifest to get approved rule source lines
function parseManifest() {
  const manifest = fs.readFileSync(MANIFEST_PATH, 'utf8');
  const approvedSection = manifest
    .split('APPROVED RULES (A + B only)')[1]
    .split('DEFERRED RULES')[0];
  const ruleBlocks = approvedSection.split(/\n(?=R\d{3} \|)/);

  const approved = [];
  for (const block of ruleBlocks) {
    const match = block.match(/^(R\d{3}) \| Order: (\d+) \| Class: ([AB]) \| Dest: ([\w\-.]+)/);
    if (!match) continue;
    const [, id, order, cls, dest] = match;
    const lineMatch = block.match(/Source lines\s*:\s*(\d+)-(\d+)/);
    const mediaMatch = block.match(/Media context\s*:\s*(.+)/);
    if (!lineMatch) continue;

    approved.push({
      id,
      order: parseInt(order),
      classification: cls,
      destination: dest,
      startLine: parseInt(lineMatch[1]),
      endLine: parseInt(lineMatch[2]),
      mediaContext: mediaMatch ? mediaMatch[1].trim() : 'none',
    });
  }
  return approved;
}

// Read the HTML and identify which lines to extract
function extractCss() {
  const approved = parseManifest();
  console.log(`Parsed ${approved.length} approved rules from manifest.`);

  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const lines = html.split('\n');

  // Build a set of line numbers that should be extracted (1-indexed)
  // For rules inside @media blocks, we need to handle them carefully
  const extractLineRanges = [];

  // Group by destination
  const destFiles = {
    'base.css': [],
    'app-switcher.css': [],
    'shared-ui.css': [],
    'utilities.css': [],
  };

  for (const rule of approved) {
    destFiles[rule.destination].push(rule);
    extractLineRanges.push({
      start: rule.startLine,
      end: rule.endLine,
      rule,
    });
  }

  // Sort ranges by start line
  extractLineRanges.sort((a, b) => a.start - b.start);

  // Now extract content for each destination file
  // We need to extract the exact CSS text from the HTML lines
  for (const rules of Object.values(destFiles)) {
    rules.sort((a, b) => a.order - b.order);
  }

  // Extract CSS content for each file
  const cssContent = {
    'base.css': [],
    'app-switcher.css': [],
    'shared-ui.css': [],
    'utilities.css': [],
  };

  // Track which @media blocks we need to recreate
  const mediaBlockTracker = {};

  for (const range of extractLineRanges) {
    const rule = range.rule;
    // Extract lines (1-indexed to 0-indexed)
    const ruleLines = [];
    for (let i = range.start - 1; i <= range.end - 1 && i < lines.length; i++) {
      ruleLines.push(lines[i]);
    }
    const ruleText = ruleLines.join('\n');

    if (rule.mediaContext !== 'none') {
      // This rule is inside a @media block
      // We need to wrap it in its media context
      if (!mediaBlockTracker[rule.destination]) {
        mediaBlockTracker[rule.destination] = {};
      }
      if (!mediaBlockTracker[rule.destination][rule.mediaContext]) {
        mediaBlockTracker[rule.destination][rule.mediaContext] = [];
      }
      mediaBlockTracker[rule.destination][rule.mediaContext].push(ruleText);
    } else {
      cssContent[rule.destination].push(ruleText);
    }
  }

  // Append media-wrapped rules
  for (const [dest, mediaGroups] of Object.entries(mediaBlockTracker)) {
    for (const [mediaQuery, ruleTexts] of Object.entries(mediaGroups)) {
      cssContent[dest].push(`${mediaQuery} {`);
      for (const rt of ruleTexts) {
        cssContent[dest].push(rt);
      }
      cssContent[dest].push(`}`);
    }
  }

  // Create styles directory
  if (!fs.existsSync(STYLES_DIR)) {
    fs.mkdirSync(STYLES_DIR, { recursive: true });
  }

  // Write CSS files
  for (const [filename, contentParts] of Object.entries(cssContent)) {
    const filePath = path.join(STYLES_DIR, filename);
    const content = contentParts.join('\n\n') + '\n';
    fs.writeFileSync(filePath, content);
    console.log(`  Written: ${filePath} (${content.length} bytes)`);
  }

  // Now modify HTML to remove extracted lines and add <link> elements
  // Build the set of lines to remove (accounting for media wrappers)
  const linesToRemove = new Set();
  for (const range of extractLineRanges) {
    for (let i = range.start; i <= range.end; i++) {
      linesToRemove.add(i);
    }
  }

  // Check if any @media blocks become empty after extraction
  // We need to scan for @media blocks and check if all their child rules were extracted
  const styleStartLine = findStyleStartLine(lines);
  const styleEndLine = findStyleEndLine(lines);

  // Find @media blocks and check if they're now empty
  const mediaBlocks = findMediaBlocks(lines, styleStartLine, styleEndLine);
  for (const mb of mediaBlocks) {
    // Check if all content lines within this media block are in linesToRemove
    let allExtracted = true;
    for (let i = mb.contentStart; i <= mb.contentEnd; i++) {
      if (!linesToRemove.has(i) && lines[i - 1].trim() !== '') {
        allExtracted = false;
        break;
      }
    }
    if (allExtracted) {
      // Remove the @media wrapper too
      linesToRemove.add(mb.openLine);
      linesToRemove.add(mb.closeLine);
      // Remove any blank lines between content and braces
      for (let i = mb.openLine; i <= mb.closeLine; i++) {
        linesToRemove.add(i);
      }
    }
  }

  // Remove blank lines that become orphaned after extraction
  // Build the new HTML
  const newLines = [];
  let linkInserted = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1; // 1-indexed

    if (lineNum === styleStartLine && !linkInserted) {
      // Insert the <link> elements before the <style> tag
      newLines.push('    <link rel="stylesheet" href="./styles/base.css" />');
      newLines.push('    <link rel="stylesheet" href="./styles/app-switcher.css" />');
      newLines.push('    <link rel="stylesheet" href="./styles/shared-ui.css" />');
      newLines.push('    <link rel="stylesheet" href="./styles/utilities.css" />');
      linkInserted = true;
    }

    if (!linesToRemove.has(lineNum)) {
      newLines.push(lines[i]);
    }
  }

  // Clean up consecutive blank lines in the style block
  const cleanedLines = cleanConsecutiveBlanks(newLines);

  // Write modified HTML
  fs.writeFileSync(HTML_PATH, cleanedLines.join('\n'));
  console.log(`\nModified: ${HTML_PATH} (${cleanedLines.join('\n').length} bytes)`);
  console.log(`Removed ${linesToRemove.size} lines from inline CSS.`);
  console.log(`Inserted 4 <link> elements.`);

  return {
    extractedRules: approved.length,
    removedLines: linesToRemove.size,
    files: Object.keys(cssContent),
  };
}

function findStyleStartLine(lines) {
  for (let i = 0; i < lines.length; i++) {
    if (/<style/i.test(lines[i])) return i + 1;
  }
  return -1;
}

function findStyleEndLine(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/<\/style>/i.test(lines[i])) return i + 1;
  }
  return -1;
}

function findMediaBlocks(lines, styleStart, styleEnd) {
  const blocks = [];
  const stack = [];

  for (let i = styleStart - 1; i < styleEnd; i++) {
    const line = lines[i];
    const mediaMatch = line.match(/^\s*@media\s/);
    if (mediaMatch && line.includes('{')) {
      stack.push({ openLine: i + 1, contentStart: i + 2 });
    }
    if (stack.length > 0 && line.trim() === '}' && !line.includes('{')) {
      // Check if this closes a media block (not a rule block)
      // Heuristic: if the indent level matches the @media indent
      const openInfo = stack[stack.length - 1];
      const openIndent = lines[openInfo.openLine - 1].search(/\S/);
      const closeIndent = line.search(/\S/);
      if (openIndent === closeIndent) {
        const info = stack.pop();
        info.closeLine = i + 1;
        info.contentEnd = i;
        blocks.push(info);
      }
    }
  }
  return blocks;
}

function cleanConsecutiveBlanks(lines) {
  const result = [];
  let prevBlank = false;
  for (const line of lines) {
    const isBlank = line.trim() === '';
    if (isBlank && prevBlank) continue;
    result.push(line);
    prevBlank = isBlank;
  }
  return result;
}

// Run
const result = extractCss();
console.log('\nExtraction complete.');
console.log(JSON.stringify(result, null, 2));
