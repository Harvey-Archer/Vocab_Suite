const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '..');
const destDir = path.resolve(srcDir, '../checkpoint-04-shared-core-css-batch1');

const IGNORED = [
  'node_modules',
  'test-results',
  'playwright-report',
  '.vite',
  '.git',
  'playwright/.cache',
];

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    if (IGNORED.includes(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log(`Creating snapshot from ${srcDir} to ${destDir}...`);
copyDir(srcDir, destDir);
console.log('Snapshot created successfully!');
