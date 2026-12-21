const fs = require('fs');
const postcss = require('postcss');
const path = require('path');
const crypto = require('crypto');

function run() {
  const args = process.argv.slice(2);
  let workspaceRoot = path.resolve(__dirname, '..');
  if (args.includes('--workspace')) {
    workspaceRoot = args[args.indexOf('--workspace') + 1];
  }
  const htmlPath = path.resolve(workspaceRoot, 'src/index.html');
  function hashText(text) {
    return crypto.createHash('sha256').update(text).digest('hex').toUpperCase();
  }
  const manifestPath = path.resolve(
    __dirname,
    '../docs/checkpoint-evidence/checkpoint-04/batch-2/CHECKPOINT4_BATCH2_RULE_MANIFEST.txt',
  );
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  let records = [];
  let currentRecord = null;
  for (const line of manifest.split(/\r?\n/)) {
    if (line.startsWith('- Stable ID:')) {
      if (currentRecord) records.push(currentRecord);
      currentRecord = { id: line.replace('- Stable ID:', '').trim() };
    } else if (currentRecord && line.trim().startsWith('Destination:')) {
      currentRecord.dest = line.split('Destination:')[1].trim();
    } else if (currentRecord && line.trim().startsWith('Text Hash:')) {
      currentRecord.hash = line.split('Text Hash:')[1].trim();
    }
  }
  if (currentRecord) records.push(currentRecord);

  const memoryRecords = records.filter((r) => r.dest === 'src/styles/memory.css');
  const scrambleRecords = records.filter((r) => r.dest === 'src/styles/scramble.css');
  const retainedRecords = records.filter((r) => r.dest === 'inline');

  if (memoryRecords.length !== 81) {
    console.error('TOTAL RECORDS PARSED:', records.length);
    if (records.length > 0) {
      console.error('FIRST RECORD:', records[0]);
    }
  }

  if (memoryRecords.length !== 81) {
    console.error('Expected 81 memory records, got ' + memoryRecords.length);
    process.exit(1);
  }
  if (scrambleRecords.length !== 57) {
    console.error('Expected 57 scramble records, got ' + scrambleRecords.length);
    process.exit(1);
  }
  if (retainedRecords.length !== 122) {
    console.error('Expected 122 retained records, got ' + retainedRecords.length);
    process.exit(1);
  }

  let htmlContent = fs.readFileSync(htmlPath, 'utf8');
  const styleStart = htmlContent.indexOf('<style>');
  const styleEnd = htmlContent.indexOf('</style>', styleStart);
  if (styleStart === -1 || styleEnd === -1) {
    console.error('Could not find <style>');
    process.exit(1);
  }

  const styleContent = htmlContent.substring(styleStart + '<style>'.length, styleEnd);

  const root = postcss.parse(styleContent);

  let memoryRoot = postcss.root();
  let scrambleRoot = postcss.root();

  // We can group rules by media query using a map.
  const extractMediaGroups = {
    memory: new Map(),
    scramble: new Map(),
  };

  let matchedIds = new Set();

  root.walkRules((rule) => {
    // Skip keyframe inner rules
    if (rule.parent && rule.parent.type === 'atrule' && rule.parent.name.includes('keyframes'))
      return;

    let parentMedia =
      rule.parent && rule.parent.type === 'atrule' && rule.parent.name === 'media'
        ? rule.parent.params
        : 'none';

    const ruleText = rule.toString();
    const hash = hashText(ruleText);

    const rec = records.find((r) => r.hash === hash && !matchedIds.has(r.id));
    if (rec) {
      matchedIds.add(rec.id);
      if (rec.dest === 'src/styles/memory.css') {
        if (parentMedia !== 'none') {
          if (!extractMediaGroups.memory.has(parentMedia))
            extractMediaGroups.memory.set(
              parentMedia,
              postcss.atRule({ name: 'media', params: parentMedia }),
            );
          extractMediaGroups.memory.get(parentMedia).append(rule.clone());
        } else {
          memoryRoot.append(rule.clone());
        }
      } else if (rec.dest === 'src/styles/scramble.css') {
        if (parentMedia !== 'none') {
          if (!extractMediaGroups.scramble.has(parentMedia))
            extractMediaGroups.scramble.set(
              parentMedia,
              postcss.atRule({ name: 'media', params: parentMedia }),
            );
          extractMediaGroups.scramble.get(parentMedia).append(rule.clone());
        } else {
          scrambleRoot.append(rule.clone());
        }
      } else {
        // Retained logic - handled below for structural preservation
      }
    }
  });

  let extractedCount = 0;
  root.walkRules((rule) => {
    if (rule.parent && rule.parent.type === 'atrule' && rule.parent.name.includes('keyframes'))
      return;
    const ruleText = rule.toString();
    const hash = hashText(ruleText);

    const rec = records.find((r) => r.hash === hash);
    if (rec && (rec.dest === 'src/styles/memory.css' || rec.dest === 'src/styles/scramble.css')) {
      rule.remove();
      extractedCount++;
    }
  });

  if (extractedCount !== 138) {
    console.error('Failed to extract exactly 138 rules from AST. Extracted: ' + extractedCount);
    process.exit(1);
  }

  // Clean up empty media queries in retained root
  root.walkAtRules('media', (atRule) => {
    if (atRule.nodes.length === 0) atRule.remove();
  });

  // Append extracted media containers
  for (let mediaRule of extractMediaGroups.memory.values()) {
    memoryRoot.append(mediaRule);
  }
  for (let mediaRule of extractMediaGroups.scramble.values()) {
    scrambleRoot.append(mediaRule);
  }

  // Prepend a nice banner to the extracted files
  memoryRoot.prepend(postcss.comment({ text: '--- Memory CSS ---' }));
  scrambleRoot.prepend(postcss.comment({ text: '--- Scramble CSS ---' }));

  const memoryCssOut = memoryRoot.toString();
  const scrambleCssOut = scrambleRoot.toString();
  let retainedCssOut = root.toString();

  // Check Sentinel
  if (!retainedCssOut.includes('/* --- Memory Game CSS --- */')) {
    console.error('Memory sentinel comment missing from retained CSS');
    process.exit(1);
  }

  // Construct new HTML
  let newHtmlContent =
    htmlContent.substring(0, styleStart) +
    '<style>\n' +
    retainedCssOut +
    '\n</style>' +
    htmlContent.substring(styleEnd + '</style>'.length);

  // Add links
  const linkInsertionPoint = newHtmlContent.indexOf(
    '<link rel="stylesheet" href="./styles/utilities.css" />',
  );
  if (linkInsertionPoint === -1) {
    console.error('Could not find utilities.css link');
    process.exit(1);
  }
  const endOfUtilities =
    linkInsertionPoint + '<link rel="stylesheet" href="./styles/utilities.css" />'.length;

  newHtmlContent =
    newHtmlContent.substring(0, endOfUtilities) +
    '\n    <link rel="stylesheet" href="./styles/memory.css" />\n    <link rel="stylesheet" href="./styles/scramble.css" />' +
    newHtmlContent.substring(endOfUtilities);

  // Write Temp files
  fs.writeFileSync(path.join(workspaceRoot, 'src/styles/memory.temp.css'), memoryCssOut);
  fs.writeFileSync(path.join(workspaceRoot, 'src/styles/scramble.temp.css'), scrambleCssOut);
  fs.writeFileSync(path.join(workspaceRoot, 'src/index.temp.html'), newHtmlContent);

  // Validations could go here (e.g. check counts again on generated files)
  const p1 = postcss.parse(memoryCssOut);
  const p2 = postcss.parse(scrambleCssOut);
  const p3 = postcss.parse(retainedCssOut);

  let p1Rules = 0;
  p1.walkRules((r) => {
    if (r.parent.type !== 'atrule' || !r.parent.name.includes('keyframes')) p1Rules++;
  });
  let p2Rules = 0;
  p2.walkRules((r) => {
    if (r.parent.type !== 'atrule' || !r.parent.name.includes('keyframes')) p2Rules++;
  });
  let p3Rules = 0;
  p3.walkRules((r) => {
    if (r.parent.type !== 'atrule' || !r.parent.name.includes('keyframes')) p3Rules++;
  });

  if (p1Rules !== 81) {
    console.error('memory.css rules mismatch: ' + p1Rules);
    process.exit(1);
  }
  if (p2Rules !== 57) {
    console.error('scramble.css rules mismatch: ' + p2Rules);
    process.exit(1);
  }
  if (p3Rules !== 122) {
    console.error('retained rules mismatch: ' + p3Rules);
    process.exit(1);
  }

  // Replace active files
  fs.renameSync(
    path.join(workspaceRoot, 'src/styles/memory.temp.css'),
    path.join(workspaceRoot, 'src/styles/memory.css'),
  );
  fs.renameSync(
    path.join(workspaceRoot, 'src/styles/scramble.temp.css'),
    path.join(workspaceRoot, 'src/styles/scramble.css'),
  );
  fs.renameSync(path.join(workspaceRoot, 'src/index.temp.html'), htmlPath);

  console.log('Extraction completed successfully.');
}

run();
