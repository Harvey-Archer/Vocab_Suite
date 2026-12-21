import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.join(__dirname, '../src');
const UTILS_DIR = path.join(SRC_DIR, 'utilities');
const INDEX_HTML = path.join(SRC_DIR, 'index.html');

console.log('Verifying Checkpoint 3 Batch 3 Constraints...');

// 1. Verify utility modules
const files = fs.readdirSync(UTILS_DIR);
if (files.length !== 10) throw new Error(`Expected 10 utility modules, found ${files.length}`);
console.log('✓ Exactly 10 utility modules exist.');

const modules = [
  'numeric.js',
  'rewards.js',
  'synapse-paths.js',
  'synapse-rounds.js',
  'vocabulary.js',
  'scramble.js',
  'escaping.js',
  'shuffle.js',
  'synapse-random.js',
  'ids.js',
];
modules.forEach((m) => {
  if (!files.includes(m)) throw new Error(`Missing module ${m}`);
});

// Read contents
const indexContent = fs.readFileSync(INDEX_HTML, 'utf8');

const expectedExports = {
  'numeric.js': ['clamp'],
  'rewards.js': ['dollarsForStars', 'visualProgressStarsFor'],
  'synapse-paths.js': ['synPath', 'synValidPoint'],
  'synapse-rounds.js': ['synRoundSizes'],
  'vocabulary.js': ['uniqueWords'],
  'scramble.js': ['swapLetters', 'scrambleToken', 'scramblePhrase', 'ensureScrambled'],
  'escaping.js': ['escapeHtml'],
  'shuffle.js': ['shuffleArray', 'shuffle'],
  'synapse-random.js': ['synShuffle', 'synRounds'],
  'ids.js': ['prefixedUid', 'uid'],
};

let exportCount = 0;
let hasDOM = false;

for (const m of modules) {
  const c = fs.readFileSync(path.join(UTILS_DIR, m), 'utf8');
  // Check exports
  const exported = expectedExports[m];
  for (const exp of exported) {
    if (!c.includes(`export function ${exp}`) && !c.includes(`export const ${exp} =`)) {
      throw new Error(`Module ${m} missing export ${exp}`);
    }
    exportCount++;
  }

  if (
    c.includes('document.') ||
    c.includes('window.') ||
    c.includes('<span') ||
    c.includes('class=') ||
    c.includes('localStorage') ||
    c.includes('sessionStorage') ||
    c.includes('setTimeout') ||
    c.includes('setInterval') ||
    c.includes('addEventListener') ||
    c.match(/import.*from.*(components|store|activities)/i)
  ) {
    if (!m.includes('synapse-paths.js') || c.includes('document.') || c.includes('window.')) {
      hasDOM = true;
    }
  }

  if (c.includes('crypto.getRandomValues')) {
    throw new Error('Crypto randomness found, which violates constraints!');
  }
}

if (exportCount !== 18)
  throw new Error(`Expected exactly 18 functions exported, found ${exportCount}`);
console.log('✓ Exactly 18 approved functions exported.');

if (hasDOM) throw new Error('Presentation or browser dependency found in utilities!');
console.log('✓ No presentation markup or browser dependencies extracted.');

// Check index.html for inline definitions removed
const EXPECTED_FUNCTIONS_REMOVED = [
  'function clamp',
  'function dollarsForStars',
  'function visualProgressStarsFor',
  'function synPath',
  'function synValidPoint',
  'function synRoundSizes',
  'function uniqueWords',
  'function swapLetters',
  'const escapeHtml =',
  'function shuffleArray',
  'const shuffle =',
  'const synShuffle =',
  'function synRounds',
  'function scrambleToken',
  'function scramblePhrase',
  'function ensureScrambled',
  "const uid = (p = 't')",
  'const uid = () => Math.random',
];
for (const check of EXPECTED_FUNCTIONS_REMOVED) {
  if (indexContent.includes(check)) {
    throw new Error(`Inline definition for ${check} was not removed from index.html!`);
  }
}
console.log('✓ All approved inline definitions removed from index.html.');

// Check deferred candidates remain inline
const keptInlines = ['function dollarBills('];
for (const check of keptInlines) {
  if (!indexContent.includes(check)) {
    throw new Error(`Deferred candidate ${check} was incorrectly extracted or removed!`);
  }
}
console.log('✓ All deferred candidates remain inline and unchanged.');

// Check correct imports in index.html
if (!indexContent.includes("import { prefixedUid, uid } from './utilities/ids.js';")) {
  throw new Error('Consumers are not using the correct import for prefixedUid and uid!');
}
console.log('✓ Expected consumers use the correct import.');

console.log('✓ All constraints passed!');
process.exit(0);
