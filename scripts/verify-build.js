import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { VERSION } from '../src/config/version.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// 1. Check version agreement
const pkgJsonPath = path.join(rootDir, 'package.json');
const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

if (pkgJson.version !== VERSION.MIGRATION_VERSION) {
  console.error(
    `ERROR: Version mismatch! package.json says ${pkgJson.version}, but config says ${VERSION.MIGRATION_VERSION}`,
  );
  process.exit(1);
}

// 2. Rename output file
const distDir = path.join(rootDir, 'dist');
const oldFile = path.join(distDir, 'index.html');
const newFile = path.join(distDir, `Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`);

if (fs.existsSync(oldFile)) {
  fs.renameSync(oldFile, newFile);
  console.log(`Renamed build artifact to: ${path.basename(newFile)}`);
} else if (!fs.existsSync(newFile)) {
  console.error('ERROR: Build output not found.');
  process.exit(1);
}

// 3. Verify exactly one HTML file in dist
const files = fs.readdirSync(distDir);
const htmlFiles = files.filter((f) => f.endsWith('.html'));

if (htmlFiles.length !== 1) {
  console.error(`ERROR: Expected exactly 1 HTML file in dist, found ${htmlFiles.length}.`);
  process.exit(1);
}

if (htmlFiles[0] !== path.basename(newFile)) {
  console.error(`ERROR: Expected ${path.basename(newFile)} but found ${htmlFiles[0]}.`);
  process.exit(1);
}

console.log('Build output verification passed.');
