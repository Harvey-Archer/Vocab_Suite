const fs = require('fs');
const path = require('path');

function generateTree(dir, prefix = '', isLast = true, depth = 0) {
  if (depth > 6) return '';
  const basename = path.basename(dir);

  if (basename.startsWith('checkpoint-') && basename !== 'checkpoint-04-shared-core-css-batch1')
    return '';

  if (
    basename === 'node_modules' ||
    basename === '.git' ||
    basename === '.vite' ||
    basename === 'test-results' ||
    basename === 'playwright-report' ||
    basename === 'dist'
  )
    return '';

  let result = prefix + (isLast ? '`-- ' : '|-- ') + basename + '\n';

  if (basename === 'fixtures' || basename === 'screenshots') {
    result += prefix + (isLast ? '    ' : '|   ') + '`-- [Collapsed...]\n';
    return result;
  }

  try {
    const items = fs.readdirSync(dir, { withFileTypes: true });
    const validItems = items.filter((i) => {
      const name = i.name;
      return (
        name !== 'node_modules' &&
        name !== '.git' &&
        name !== '.vite' &&
        name !== 'test-results' &&
        name !== 'playwright-report' &&
        name !== 'dist'
      );
    });

    validItems.forEach((item, index) => {
      const isItemLast = index === validItems.length - 1;
      const newPrefix = prefix + (isLast ? '    ' : '|   ');

      if (item.isDirectory()) {
        result += generateTree(path.join(dir, item.name), newPrefix, isItemLast, depth + 1);
      } else {
        result += newPrefix + (isItemLast ? '`-- ' : '|-- ') + item.name + '\n';
      }
    });
  } catch {
    return result;
  }

  return result;
}

const v3Path = path.resolve(__dirname, '..');
const snapshotPath = path.resolve(__dirname, '../../checkpoint-04-shared-core-css-batch1');

const v3Tree = generateTree(v3Path, '', false);
let cleanTree = '';
if (fs.existsSync(snapshotPath)) {
  cleanTree = generateTree(snapshotPath, '', true);
}

const outPath = path.join(
  v3Path,
  'docs/checkpoint-evidence/checkpoint-04/batch-1/recovery/BATCH1_SNAPSHOT_MANIFEST.txt',
);
fs.writeFileSync(outPath, v3Tree + cleanTree);
console.log('Created BATCH1_SNAPSHOT_MANIFEST.txt');
