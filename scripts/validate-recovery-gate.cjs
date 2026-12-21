const fs = require('fs');

const logPath = 'docs/checkpoint-evidence/checkpoint-04/batch-1/recovery/BATCH1_RECOVERY_GATE_RESULTS.txt';
const outputPath = 'docs/checkpoint-evidence/checkpoint-04/batch-1/recovery/BATCH1_RECOVERY_GATE_LOG_VALIDATION.txt';

if (!fs.existsSync(logPath)) {
    console.error('Missing gate log.');
    process.exit(1);
}

const content = fs.readFileSync(logPath, 'utf8');

const expectedCommands = [
    'npm run test',
    'node scripts/verify-css-boundary.cjs --baseline --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html',
    'node scripts/verify-css-boundary.cjs --extraction batch-1 --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html',
    'npx vitest run tests/css/verify-css-boundary.test.js tests/build/reorder-css.test.js',
    'npm run verify:utilities',
    'npm run verify:workspace',
    'npm run lint',
    'npm run format:check',
    'npm run build',
    'npm run verify:build',
    'node scripts/reorder-css.cjs dist/Vocab_Suite_v2.6.6-refactor.0.html',
    'set VOCAB_TEST_TARGET=source&& npx playwright test tests/e2e/baseline/checkpoint-04-shared-core.visual.spec.js --project=baseline',
    'set VOCAB_TEST_TARGET=dist&& npx playwright test tests/e2e/baseline/checkpoint-04-shared-core.visual.spec.js --project=baseline',
    'powershell.exe -File scripts/run-focused-playwright.ps1'
];

let validationResult = '================================================================================\n';
validationResult += 'BATCH 1 RECOVERY GATE LOG VALIDATION\n';
validationResult += '================================================================================\n\n';

let passed = true;

// 1. Check exact 14 blocks
const blockMatches = [...content.matchAll(/BLOCK: (\d+)/g)];
if (blockMatches.length === 14) {
    validationResult += 'CHECK 1 (14 Blocks): PASS\n';
} else {
    validationResult += `CHECK 1 (14 Blocks): FAIL (Found ${blockMatches.length})\n`;
    passed = false;
}

// 2. Check exact order
let orderPassed = true;
const cmdMatches = [...content.matchAll(/COMMAND: (.*)/g)];
for (let i = 0; i < 14; i++) {
    if (!cmdMatches[i] || cmdMatches[i][1].trim() !== expectedCommands[i]) {
        orderPassed = false;
        break;
    }
}
if (orderPassed) {
    validationResult += 'CHECK 2 (Exact Command Order): PASS\n';
} else {
    validationResult += 'CHECK 2 (Exact Command Order): FAIL\n';
    passed = false;
}

// 3. Check all exit codes 0
const exitCodeMatches = [...content.matchAll(/EXIT CODE: (\d+)/g)];
const allZeros = exitCodeMatches.length === 14 && exitCodeMatches.every(m => m[1] === '0');
if (allZeros) {
    validationResult += 'CHECK 3 (All Exit Codes 0): PASS\n';
} else {
    validationResult += 'CHECK 3 (All Exit Codes 0): FAIL\n';
    passed = false;
}

// 4. Reorder idempotence (Block 11)
const idempotenceMatch = content.includes('Cascade order is already correct (Bundle -> Inline). No action needed.');
const hashesMatch = [...content.matchAll(/ARTIFACT HASH (BEFORE|AFTER): ([A-F0-9]{64})/g)];
const hashBefore = hashesMatch[0] ? hashesMatch[0][2] : null;
const hashAfter = hashesMatch[1] ? hashesMatch[1][2] : null;

if (idempotenceMatch && hashBefore === hashAfter) {
    validationResult += 'CHECK 4 (Reorder Idempotence): PASS\n';
} else {
    validationResult += 'CHECK 4 (Reorder Idempotence): FAIL\n';
    passed = false;
}

// 5. Artifact bytes and hash
const expectedHash = '6D054001EBBBA864C4EB25FBFC8EC6E91F99F8A56EAE9EAABC6ACDC36BFCFEFE';
if (hashBefore === expectedHash) {
    validationResult += 'CHECK 5 (Artifact Hash): PASS\n';
} else {
    validationResult += `CHECK 5 (Artifact Hash): FAIL (Expected ${expectedHash}, Got ${hashBefore})\n`;
    passed = false;
}

// 6. No screenshot-update command
if (!content.includes('--update-snapshots')) {
    validationResult += 'CHECK 6 (No Screenshot Updates): PASS\n';
} else {
    validationResult += 'CHECK 6 (No Screenshot Updates): FAIL\n';
    passed = false;
}

// 7. No broad format command
if (!content.includes('--write .')) {
    validationResult += 'CHECK 7 (No Broad Formatting): PASS\n';
} else {
    validationResult += 'CHECK 7 (No Broad Formatting): FAIL\n';
    passed = false;
}

validationResult += `\nOVERALL VALIDATION: ${passed ? 'PASS' : 'FAIL'}\n`;

fs.writeFileSync(outputPath, validationResult);
console.log(passed ? 'Validation Passed.' : 'Validation Failed.');
process.exit(passed ? 0 : 1);
