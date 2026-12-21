const fs = require('fs');

const logContent = fs.readFileSync(
  'docs/checkpoint-evidence/checkpoint-03/batch-1/FULL_GATE_RESULTS.txt',
  'utf8',
);

const blocks = logContent
  .split('==================================================')
  .map((b) => b.trim())
  .filter((b) => b.length > 0);

const expectedCommands = [
  'npm run test',
  'npm run verify:utilities',
  'npm run lint',
  'npm run format:check',
  'npm run build',
  'npm run verify:build',
  'npm run test:e2e:baseline',
  'npm run test:e2e:build',
];

let validationPass = true;
const checks = [];

function check(condition, message) {
  checks.push(`${condition ? 'PASS' : 'FAIL'}: ${message}`);
  if (!condition) validationPass = false;
}

check(blocks.length === 8, `Found ${blocks.length} blocks, expected 8.`);

for (let i = 0; i < blocks.length; i++) {
  const block = blocks[i];
  const cmdMatch = block.match(/^COMMAND: (.*)$/m);
  check(
    cmdMatch && cmdMatch[1] === expectedCommands[i],
    `Block ${i} command matches ${expectedCommands[i]}`,
  );

  check(/START TIME:/m.test(block), `Block ${i} has START TIME`);
  check(/END TIME:/m.test(block), `Block ${i} has END TIME`);

  const durationMatch = block.match(/DURATION: ([\d.]+)s/);
  check(durationMatch, `Block ${i} has DURATION`);

  const exitMatch = block.match(/EXIT CODE: (\d+)/);
  check(exitMatch && exitMatch[1] === '0', `Block ${i} has EXIT CODE 0`);

  if (expectedCommands[i] === 'npm run build') {
    check(!/playwright/i.test(block), `Build block does not contain Playwright output`);
    check(/vite/i.test(block) && /building/i.test(block), `Build block contains Vite output`);
  }

  if (
    expectedCommands[i] === 'npm run test:e2e:baseline' ||
    expectedCommands[i] === 'npm run test:e2e:build'
  ) {
    const passedMatch = block.match(/(\d+) passed/);
    check(passedMatch && passedMatch[1] === '55', `E2E block reports 55 passed`);
  }
}

fs.writeFileSync(
  'docs/checkpoint-evidence/checkpoint-03/batch-1/FULL_GATE_LOG_VALIDATION.txt',
  checks.join('\n'),
);

if (!validationPass) {
  console.error('Validation failed!');
  process.exit(1);
} else {
  console.log('Validation passed completely.');
}
