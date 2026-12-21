const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const BATCH1_DIR = path.join(rootDir, 'docs/checkpoint-evidence/checkpoint-03/batch-1');

// Ensure directory exists
if (!fs.existsSync(BATCH1_DIR)) {
  fs.mkdirSync(BATCH1_DIR, { recursive: true });
}

const outputFile = path.join(BATCH1_DIR, 'DIRECTORY_TREE_BATCH1.txt');

function generateTree(dir, prefix = '') {
  const IGNORED = [
    'node_modules',
    '.git',
    '.vite',
    'test-results',
    'playwright-report',
    'playwright/.cache',
    'dist', // only output specific things
  ];

  let result = '';
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return result;
  }

  // Filter and sort
  entries = entries
    .filter((e) => !IGNORED.includes(e.name))
    .sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const isLast = i === entries.length - 1;
    const connector = isLast ? '└── ' : '├── ';

    result += `${prefix}${connector}${entry.name}\n`;

    if (entry.isDirectory()) {
      const nextPrefix = prefix + (isLast ? '    ' : '│   ');
      result += generateTree(path.join(dir, entry.name), nextPrefix);
    }
  }
  return result;
}

const treeHeader = `CHECKPOINT 3 BATCH 1 - SOURCE EVIDENCE TREE
=============================================
Generated: ${new Date().toISOString()}

`;

const tree = generateTree(rootDir);
fs.writeFileSync(outputFile, treeHeader + tree, 'utf8');
console.log(`Created ${outputFile}`);
