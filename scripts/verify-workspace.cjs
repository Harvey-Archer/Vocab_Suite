const fs = require('fs');
const path = require('path');

let errors = 0;

function assertAbsent(filePath, reason) {
  const fullPath = path.resolve(__dirname, '..', filePath);
  if (fs.existsSync(fullPath)) {
    console.error(`\x1b[31mFAIL: ${filePath} is present. Reason: ${reason}\x1b[0m`);
    errors++;
  }
}

function assertPresent(filePath, reason) {
  const fullPath = path.resolve(__dirname, '..', filePath);
  if (!fs.existsSync(fullPath)) {
    console.error(`\x1b[31mFAIL: ${filePath} is missing. Reason: ${reason}\x1b[0m`);
    errors++;
  }
}

console.log('Verifying workspace hygiene...');

assertAbsent('scripts/build-tree-docs.cjs', 'Obsolete duplicate tree generator must not return.');
assertAbsent('generate_tree.js', 'Temporary tree helpers must not exist at project root.');
assertAbsent('temp_out.log', 'Transient gate outputs must be cleaned up.');
assertAbsent('temp_out_gate.log', 'Transient gate outputs must not exist.');
assertAbsent(
  'format_diff.txt',
  'Transient Prettier diff artifact must not remain at project root.',
);
assertAbsent(
  'Dagestan_ProjectsEducational_Park_V2.6vocab-suite-v3docscheckpoint-evidencecheckpoint-04batch-3',
  'Malformed path directory from backslash-escape bug must not remain at project root.',
);
assertAbsent(
  'CHECKPOINT7_SCRAMBLE_MODULE_FINAL_ACCEPTANCE.txt',
  'Loose checkpoint acceptance files must not remain at project root.',
);
assertAbsent(
  'Checkpoint_1B_Report.md',
  'Loose checkpoint reports must not remain at project root.',
);
assertAbsent('Checkpoint_2_Report.md', 'Loose checkpoint reports must not remain at project root.');
assertAbsent(
  'Checkpoint_3_Batch1_Report.md',
  'Loose checkpoint reports must not remain at project root.',
);
assertAbsent(
  'Checkpoint_3_Batch2_Report.md',
  'Loose checkpoint reports must not remain at project root.',
);
assertAbsent(
  'Checkpoint_3_Batch3_Report.md',
  'Loose checkpoint reports must not remain at project root.',
);
assertAbsent(
  'Checkpoint_4_Batch1_Report.md',
  'Loose checkpoint reports must not remain at project root.',
);
assertAbsent(
  'Checkpoint_4_Batch2_Implementation_Plan.md',
  'Loose checkpoint plans must not remain at project root.',
);
assertAbsent(
  'Checkpoint_4_Implementation_Plan.md',
  'Loose checkpoint plans must not remain at project root.',
);
assertAbsent('DIRECTORY_TREE.md', 'Loose directory tree snapshot must not remain at project root.');
assertPresent('scripts/generate-evidence-tree.cjs', 'Maintained tree generator must exist.');

if (errors > 0) {
  console.error(`\x1b[31mWorkspace hygiene verification failed with ${errors} errors.\x1b[0m`);
  process.exit(1);
} else {
  console.log('\x1b[32m✓ Workspace hygiene verified.\x1b[0m');
  process.exit(0);
}
