const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const wsRoot = 'D:/Dagestan_Projects/Educational_Park_V2.6/vocab-suite-v3';
const snapRoot = 'D:/Dagestan_Projects/Educational_Park_V2.6/checkpoint-10-performance-preflight';

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

// 1. Delete existing snapshot directory if present
if (fs.existsSync(snapRoot)) {
  console.log('Deleting existing preflight snapshot:', snapRoot);
  fs.rmSync(snapRoot, { recursive: true, force: true });
  console.log('Deleted successfully.');
}

// Exclusions applied before recursion:
const EXCLUDE_DIRS = new Set(['node_modules', 'test-results', '.git', 'scratch']);

const EXCLUDE_PATHS = new Set([
  path.normalize('docs/checkpoint-evidence/checkpoint-04/integration-spike/method-a-links/dist'),
  path.normalize('docs/checkpoint-evidence/checkpoint-04/integration-spike/method-b-imports/dist'),
  path.normalize(
    'docs/checkpoint-evidence/checkpoint-04/integration-spike/method-c-js-imports/dist',
  ),
]);

let copiedFiles = 0;
let copiedDirs = 0;
let copiedBytes = 0;

function copyRecursive(srcDir, destDir) {
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
    copiedDirs++;
  }

  const entries = fs.readdirSync(srcDir);
  for (const entry of entries) {
    if (EXCLUDE_DIRS.has(entry)) {
      continue;
    }

    const srcPath = path.join(srcDir, entry);
    const relFromWs = path.relative(wsRoot, srcPath);

    if (EXCLUDE_PATHS.has(path.normalize(relFromWs))) {
      continue;
    }

    const stat = fs.statSync(srcPath);
    const destPath = path.join(destDir, entry);

    if (stat.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      copiedFiles++;
      copiedBytes += stat.size;
    }
  }
}

console.log('Starting snapshot recreation from workspace...');
copyRecursive(wsRoot, snapRoot);
console.log(
  'Copy complete: copied',
  copiedFiles,
  'files across',
  copiedDirs,
  'directories, total',
  copiedBytes,
  'bytes.',
);

// Verification:
console.log('\n--- VERIFICATION OF SNAPSHOT INTEGRITY ---');

// Collect all files in workspace that should be in snapshot
const wsFiles = new Map();
function walkWs(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    if (EXCLUDE_DIRS.has(entry)) continue;
    const full = path.join(dir, entry);
    const rel = path.relative(wsRoot, full);
    if (EXCLUDE_PATHS.has(path.normalize(rel))) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkWs(full);
    } else {
      wsFiles.set(rel, { size: stat.size, sha: sha256(full) });
    }
  }
}
walkWs(wsRoot);

// Collect all files in snapshot
const snapFiles = new Map();
let snapDirsCount = 0;
let snapZeroByteFiles = [];
function walkSnap(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const rel = path.relative(snapRoot, full);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      snapDirsCount++;
      walkSnap(full);
    } else {
      if (stat.size === 0) snapZeroByteFiles.push(rel);
      snapFiles.set(rel, { size: stat.size, sha: sha256(full) });
    }
  }
}
walkSnap(snapRoot);

let missingCount = 0;
let mismatchCount = 0;
let unexpectedCount = 0;
let transientCount = 0;

for (const [rel, wsMeta] of wsFiles.entries()) {
  const snapMeta = snapFiles.get(rel);
  if (!snapMeta) {
    console.error('MISSING in snapshot:', rel);
    missingCount++;
  } else if (snapMeta.size !== wsMeta.size || snapMeta.sha !== wsMeta.sha) {
    console.error('MISMATCH:', rel, 'WS:', wsMeta, 'SNAP:', snapMeta);
    mismatchCount++;
  }
}

for (const [rel] of snapFiles.entries()) {
  if (!wsFiles.has(rel)) {
    console.error('UNEXPECTED in snapshot:', rel);
    unexpectedCount++;
  }
  // Check for transient indicators
  const parts = rel.split(/[\\/]/);
  if (
    parts.includes('node_modules') ||
    parts.includes('test-results') ||
    parts.includes('.git') ||
    parts[0] === 'scratch'
  ) {
    console.error('TRANSIENT found in snapshot:', rel);
    transientCount++;
  }
}

console.log('\nVERIFICATION SUMMARY:');
console.log('Total Snapshot Files:', snapFiles.size);
console.log('Total Snapshot Directories:', snapDirsCount);
console.log('Total Snapshot Bytes:', copiedBytes);
console.log('Zero-byte files in snapshot:', snapZeroByteFiles);
console.log('Missing:', missingCount);
console.log('Mismatches:', mismatchCount);
console.log('Unexpected:', unexpectedCount);
console.log('Transient:', transientCount);
console.log(
  'Snapshot Integrity:',
  missingCount === 0 && mismatchCount === 0 && unexpectedCount === 0 && transientCount === 0
    ? 'PASSED'
    : 'FAILED',
);
