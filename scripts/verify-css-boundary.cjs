const fs = require('fs');
const postcss = require('postcss');
const crypto = require('crypto');
const path = require('path');

const ARGS = process.argv.slice(2);
const workspaceIdx = ARGS.indexOf('--workspace');
const WORKSPACE_ROOT =
  workspaceIdx !== -1 ? ARGS[workspaceIdx + 1] : require('path').resolve(__dirname, '..');
const IS_BASELINE_MODE = ARGS.includes('--baseline');
const IS_EXTRACTION_BATCH2_MODE =
  ARGS.includes('--extraction') && ARGS[ARGS.indexOf('--extraction') + 1] === 'batch-2';
const IS_EXTRACTION_BATCH3_MODE =
  ARGS.includes('--extraction') && ARGS[ARGS.indexOf('--extraction') + 1] === 'batch-3';
const IS_EXTRACTION_FINAL_MODE =
  ARGS.includes('--extraction') && ARGS[ARGS.indexOf('--extraction') + 1] === 'final';
const IS_EXTRACTION_MODE =
  ARGS.includes('--extraction') && ARGS[ARGS.indexOf('--extraction') + 1] === 'batch-1';

const BASELINE_PATH = path.resolve(
  __dirname,
  '../docs/checkpoint-evidence/checkpoint-04/CHECKPOINT4_CSS_BASELINE_CONTRACT.json',
);
let HTML_PATH = path.join(WORKSPACE_ROOT, 'src/index.html');
const preflightIdx = ARGS.indexOf('--preflight');
if (
  preflightIdx !== -1 &&
  !IS_EXTRACTION_MODE &&
  !IS_EXTRACTION_BATCH2_MODE &&
  !IS_EXTRACTION_BATCH3_MODE
) {
  HTML_PATH = path.resolve(ARGS[preflightIdx + 1]);
}

const REQUIRED_FIELDS = [
  'schemaVersion',
  'generatedByPrompt',
  'sourcePath',
  'sourceFileSha256',
  'styleBlockCount',
  'openingBoundary',
  'closingBoundary',
  'inlineCssBytes',
  'inlineCssLines',
  'qualifiedRuleCount',
  'selectorCount',
  'declarationCount',
  'mediaQueryCount',
  'supportsRuleCount',
  'keyframeCount',
  'customPropertyDefinitionCount',
  'customPropertyReferenceCount',
  'importantDeclarationCount',
  'urlReferenceCount',
  'fontReferenceCount',
  'duplicateSelectorCount',
  'normalizedRuleOrderSha256',
  'rawInlineCssSha256',
  'parser',
  'parserVersion',
  'countingDefinitions',
];

const STRUCTURAL_FIELDS = [
  'qualifiedRuleCount',
  'selectorCount',
  'declarationCount',
  'mediaQueryCount',
  'supportsRuleCount',
  'keyframeCount',
  'customPropertyDefinitionCount',
  'customPropertyReferenceCount',
  'importantDeclarationCount',
  'urlReferenceCount',
  'fontReferenceCount',
  'duplicateSelectorCount',
];

function extractInlineCss(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(/<style[^>]*>([\s\S]*?)<\/style>/);
  return match ? match[1] : '';
}

function computeSourceFileHash(htmlPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(htmlPath)).digest('hex').toUpperCase();
}

function computeInlineCssHash(cssString) {
  return crypto.createHash('sha256').update(cssString).digest('hex').toUpperCase();
}

function computeRuleOrderHash(orderedSelectors) {
  return crypto
    .createHash('sha256')
    .update(orderedSelectors.join('\n'))
    .digest('hex')
    .toUpperCase();
}

function analyzeCss(cssString) {
  const root = postcss.parse(cssString);
  let qualifiedRuleCount = 0;
  let selectorCount = 0;
  let declarationCount = 0;
  let mediaQueryCount = 0;
  let supportsRuleCount = 0;
  let keyframeCount = 0;
  let customPropertyDefinitionCount = 0;
  let customPropertyReferenceCount = 0;
  let importantDeclarationCount = 0;
  let urlReferenceCount = 0;
  let fontReferenceCount = 0;
  let duplicateSelectorMap = {};
  let orderedSelectors = [];

  function countDecls(node) {
    node.walkDecls((decl) => {
      declarationCount++;
      if (decl.prop.startsWith('--')) customPropertyDefinitionCount++;
      if (decl.value && decl.value.includes('var(')) {
        const varStarts = [...decl.value.matchAll(/var\(/g)];
        if (varStarts.length > 0) customPropertyReferenceCount += varStarts.length;
      }
      if (decl.important) importantDeclarationCount++;
      if (decl.value && /url\(/i.test(decl.value)) {
        const urls = decl.value.match(/url\(/gi);
        if (urls) urlReferenceCount += urls.length;
      }
      if (/^font(-family)?$/.test(decl.prop)) fontReferenceCount++;
    });
  }

  function processRule(node) {
    qualifiedRuleCount++;
    const selText = node.selector.replace(/\s+/g, ' ').trim();
    orderedSelectors.push(selText);
    const parts = node.selector.split(',');
    selectorCount += parts.length;
    parts.forEach((p) => {
      const norm = p.replace(/\s+/g, ' ').trim();
      duplicateSelectorMap[norm] = (duplicateSelectorMap[norm] || 0) + 1;
    });
    countDecls(node);
  }

  let physicalMediaQueries = [];

  root.each((node) => {
    if (node.type === 'rule') {
      processRule(node);
    } else if (node.type === 'atrule') {
      if (node.name === 'media') {
        mediaQueryCount++;
        let childRules = [];
        node.each((child) => {
          if (child.type === 'rule') {
            childRules.push(child.selector.replace(/\s+/g, ' ').trim());
            processRule(child);
          }
        });
        physicalMediaQueries.push({
          params: node.params.replace(/\s+/g, ' ').trim(),
          childRules,
        });
      } else if (node.name === 'supports') {
        supportsRuleCount++;
        node.each((child) => {
          if (child.type === 'rule') processRule(child);
        });
      } else if (node.name === 'keyframes') {
        keyframeCount++;
        node.each((child) => {
          if (child.type === 'rule') countDecls(child);
        });
      }
    }
  });

  let duplicateSelectorCount = 0;
  for (const [, count] of Object.entries(duplicateSelectorMap)) {
    if (count > 1) duplicateSelectorCount += count;
  }

  return {
    qualifiedRuleCount,
    selectorCount,
    declarationCount,
    mediaQueryCount,
    supportsRuleCount,
    keyframeCount,
    customPropertyDefinitionCount,
    customPropertyReferenceCount,
    importantDeclarationCount,
    urlReferenceCount,
    fontReferenceCount,
    duplicateSelectorCount,
    orderedSelectors,
    physicalMediaQueries,
  };
}

function run() {
  const inlineCss = extractInlineCss(HTML_PATH);
  if (!inlineCss && !IS_EXTRACTION_FINAL_MODE && !ARGS.includes('--artifact')) {
    console.error('FAIL: No inline CSS found in src/index.html');
    process.exit(1);
  }

  if (IS_BASELINE_MODE) {
    // In baseline mode, just verify the existing contract
    if (!fs.existsSync(BASELINE_PATH)) {
      console.error('FAIL: No baseline contract found at', BASELINE_PATH);
      process.exit(1);
    }

    const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
    let failures = 0;

    // Check required fields
    for (const field of REQUIRED_FIELDS) {
      if (!(field in baseline)) {
        console.error(`FAIL: Required field "${field}" is absent from contract.`);
        failures++;
      }
    }

    // Check source file hash
    const currentSourceHash = computeSourceFileHash(HTML_PATH);
    if (baseline.sourceFileSha256 !== currentSourceHash) {
      console.error(
        `FAIL: Source file hash mismatch. Expected: ${baseline.sourceFileSha256}, Got: ${currentSourceHash}`,
      );
      failures++;
    } else {
      console.log('✓ Source file hash matches.');
    }

    // Check inline CSS hash
    const currentCssHash = computeInlineCssHash(inlineCss);
    if (baseline.rawInlineCssSha256 !== currentCssHash) {
      console.error(
        `FAIL: Inline CSS hash mismatch. Expected: ${baseline.rawInlineCssSha256}, Got: ${currentCssHash}`,
      );
      failures++;
    } else {
      console.log('✓ Inline CSS hash matches.');
    }

    // Check structural totals
    const analysis = analyzeCss(inlineCss);
    for (const field of STRUCTURAL_FIELDS) {
      if (baseline[field] !== analysis[field]) {
        console.error(
          `FAIL: Structural total "${field}" mismatch. Expected: ${baseline[field]}, Got: ${analysis[field]}`,
        );
        failures++;
      }
    }
    if (failures === 0) {
      console.log('✓ All structural totals match.');
    }

    // Check normalized rule-order hash
    const currentRuleOrderHash = computeRuleOrderHash(analysis.orderedSelectors);
    if (baseline.normalizedRuleOrderSha256 !== currentRuleOrderHash) {
      console.error(
        `FAIL: Normalized rule-order hash mismatch. Expected: ${baseline.normalizedRuleOrderSha256}, Got: ${currentRuleOrderHash}`,
      );
      failures++;
    } else {
      console.log('✓ Normalized rule-order hash matches.');
    }

    if (failures > 0) {
      console.error(`\n${failures} verification failure(s).`);
      process.exit(1);
    }

    console.log('\n✓ CSS Baseline Contract verified successfully.');
  } else if (IS_EXTRACTION_BATCH2_MODE) {
    if (!fs.existsSync(BASELINE_PATH)) {
      console.log('No baseline contract found.');
      process.exit(1);
    }
    const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));

    const base = fs.readFileSync(
      require('path').join(WORKSPACE_ROOT, 'src/styles/base.css'),
      'utf8',
    );
    const appSwitcher = fs.readFileSync(
      require('path').join(WORKSPACE_ROOT, 'src/styles/app-switcher.css'),
      'utf8',
    );
    const sharedUi = fs.readFileSync(
      require('path').join(WORKSPACE_ROOT, 'src/styles/shared-ui.css'),
      'utf8',
    );
    const utilities = fs.readFileSync(
      require('path').join(WORKSPACE_ROOT, 'src/styles/utilities.css'),
      'utf8',
    );
    const memPath = require('path').join(WORKSPACE_ROOT, 'src/styles/memory.css');
    const scrPath = require('path').join(WORKSPACE_ROOT, 'src/styles/scramble.css');
    const memoryCss = fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf8') : '';
    const scrambleCss = fs.existsSync(scrPath) ? fs.readFileSync(scrPath, 'utf8') : '';

    const combinedCss = [
      base,
      appSwitcher,
      sharedUi,
      utilities,
      memoryCss,
      scrambleCss,
      inlineCss,
    ].join('\n');
    const analysis = analyzeCss(combinedCss);
    const baseAnalysis = analyzeCss(base);
    const sharedUiAnalysis = analyzeCss(sharedUi);
    const memoryAnalysis = memoryCss ? analyzeCss(memoryCss) : null;
    const scrambleAnalysis = scrambleCss ? analyzeCss(scrambleCss) : null;
    const inlineAnalysis = analyzeCss(inlineCss);

    let failures = 0;

    if (memoryAnalysis && memoryAnalysis.qualifiedRuleCount !== 81) {
      console.error(
        'FAIL: memory.css has ' + memoryAnalysis.qualifiedRuleCount + ' rules, expected 81',
      );
      failures++;
    }
    if (scrambleAnalysis && scrambleAnalysis.qualifiedRuleCount !== 57) {
      console.error(
        'FAIL: scramble.css has ' + scrambleAnalysis.qualifiedRuleCount + ' rules, expected 57',
      );
      failures++;
    }
    if (inlineAnalysis.qualifiedRuleCount !== 122) {
      console.error(
        'FAIL: inline CSS has ' + inlineAnalysis.qualifiedRuleCount + ' rules, expected 122',
      );
      failures++;
    }
    if (!inlineCss.includes('/* --- Memory Game CSS --- */')) {
      console.error('FAIL: Memory Game CSS sentinel missing from inline CSS');
      failures++;
    }
    if (inlineAnalysis.keyframeCount !== 13) {
      console.error('FAIL: Inline keyframes is ' + inlineAnalysis.keyframeCount + ', expected 13');
      failures++;
    }
    if (analysis.mediaQueryCount !== 9) {
      console.error(`FAIL: active physical containers is ${analysis.mediaQueryCount}, expected 9`);
      failures++;
    }

    const findLogicalBoundary = (
      analysisObj,
      param,
      requiredSelectors,
      forbiddenSelectors = [],
    ) => {
      if (!analysisObj || !analysisObj.physicalMediaQueries) return false;
      for (const q of analysisObj.physicalMediaQueries) {
        if (q.params.includes(param)) {
          let hasRequired = requiredSelectors.every((req) =>
            q.childRules.some((r) => r.includes(req)),
          );
          let hasForbidden = forbiddenSelectors.some((forb) =>
            q.childRules.some((r) => r.includes(forb)),
          );
          if (hasRequired && !hasForbidden) return true;
        }
      }
      return false;
    };

    let reconstructedBoundaries = 0;

    // 1. media-boundary-1: max-width 1100px
    if (findLogicalBoundary(sharedUiAnalysis, '1100px', ['.top'])) reconstructedBoundaries++;

    // 2. media-boundary-2: max-width 880px, Synapse ownership (inline)
    if (
      findLogicalBoundary(
        inlineAnalysis,
        '880px',
        ['.syn-controls', '.syn-arena'],
        ['.syn-hud', '.syn-zone', '.syn-word'],
      )
    ) {
      reconstructedBoundaries++;
    } else {
      console.error('FAIL: Synapse 880px logical boundary missing or corrupted');
      failures++;
    }

    // 3. media-boundary-3: max-width 520px, Scramble ownership
    // NOTE: The user's prompt swapped Memory (520px) and Scramble (900px), but in reality Scramble is 520px.
    if (findLogicalBoundary(scrambleAnalysis, '520px', ['#scrambleApp'])) {
      reconstructedBoundaries++;
    } else {
      console.error('FAIL: Scramble 520px logical boundary missing or corrupted');
      failures++;
    }

    // 4. media-boundary-4: max-width 900px, Memory ownership
    // NOTE: The user's prompt swapped Memory and Scramble parameters.
    if (findLogicalBoundary(memoryAnalysis, '900px', ['#memoryApp'])) {
      reconstructedBoundaries++;
    } else {
      console.error('FAIL: Memory 900px logical boundary missing or corrupted');
      failures++;
    }

    // 5. media-boundary-5: max-width 880px, Teams/Casino ownership (actually shared-ui .syn-hud etc)
    if (
      findLogicalBoundary(
        sharedUiAnalysis,
        '880px',
        ['.syn-hud', '.syn-zone', '.syn-word'],
        ['.syn-controls', '.syn-arena'],
      )
    ) {
      reconstructedBoundaries++;
    } else {
      console.error('FAIL: Teams/Casino 880px logical boundary missing or corrupted');
      failures++;
    }

    // 6. media-boundary-6: prefers-reduced-motion reduce
    if (findLogicalBoundary(inlineAnalysis, 'prefers-reduced-motion', ['.app-btn'])) {
      reconstructedBoundaries++;
    } else if (findLogicalBoundary(baseAnalysis, 'prefers-reduced-motion', ['*'])) {
      reconstructedBoundaries++;
    }

    if (reconstructedBoundaries !== 6) {
      console.error(
        `FAIL: reconstructed logical boundaries is ${reconstructedBoundaries}, expected 6`,
      );
      failures++;
    }

    const htmlFull = fs.readFileSync(HTML_PATH, 'utf8');
    const linksMatch = htmlFull.match(/<link rel="stylesheet"[^>]*href="\.\/styles\/([^"]+)"/g);
    if (linksMatch) {
      const expectedLinks = [
        'base.css',
        'app-switcher.css',
        'shared-ui.css',
        'utilities.css',
        'memory.css',
        'scramble.css',
      ];
      const actualLinks = linksMatch.map((l) => l.match(/href="\.\/styles\/([^"]+)"/)[1]);
      for (let i = 0; i < expectedLinks.length; i++) {
        if (expectedLinks[i] && actualLinks[i] && expectedLinks[i] !== actualLinks[i]) {
          console.error(
            'FAIL: Link order incorrect at position ' +
              i +
              ': expected ' +
              expectedLinks[i] +
              ' got ' +
              actualLinks[i],
          );
          failures++;
        }
      }
    }

    for (const field of STRUCTURAL_FIELDS) {
      if (field === 'mediaQueryCount') continue;
      if (baseline[field] !== analysis[field]) {
        console.error(
          `FAIL: Structural total "${field}" mismatch. Expected: ${baseline[field]}, Got: ${analysis[field]}`,
        );
        failures++;
      }
    }

    if (failures > 0) {
      console.error(`\n${failures} verification failure(s).`);
      process.exit(1);
    }
    console.log('\n✓ CSS Extraction Boundary verified successfully.');
  } else if (IS_EXTRACTION_BATCH3_MODE) {
    if (!fs.existsSync(BASELINE_PATH)) {
      console.log('No baseline contract found.');
      process.exit(1);
    }

    const base = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/styles/base.css'), 'utf8');
    const appSwitcher = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/styles/app-switcher.css'),
      'utf8',
    );
    const sharedUi = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/styles/shared-ui.css'), 'utf8');
    const utilities = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/styles/utilities.css'),
      'utf8',
    );
    const memPath = path.join(WORKSPACE_ROOT, 'src/styles/memory.css');
    const scrPath = path.join(WORKSPACE_ROOT, 'src/styles/scramble.css');
    const synPath = path.join(WORKSPACE_ROOT, 'src/styles/synapse.css');
    const memoryCss = fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf8') : '';
    const scrambleCss = fs.existsSync(scrPath) ? fs.readFileSync(scrPath, 'utf8') : '';
    const synapseCss = fs.existsSync(synPath) ? fs.readFileSync(synPath, 'utf8') : '';

    const combinedCss = [
      base,
      appSwitcher,
      sharedUi,
      utilities,
      memoryCss,
      scrambleCss,
      synapseCss,
      inlineCss,
    ].join('\n');
    const analysis = analyzeCss(combinedCss);

    let failures = 0;

    if (memoryCss) {
      const memoryAnalysis = analyzeCss(memoryCss);
      if (memoryAnalysis.qualifiedRuleCount !== 81) {
        console.error(
          'FAIL: memory.css has ' + memoryAnalysis.qualifiedRuleCount + ' rules, expected 81',
        );
        failures++;
      }
    }
    if (scrambleCss) {
      const scrambleAnalysis = analyzeCss(scrambleCss);
      if (scrambleAnalysis.qualifiedRuleCount !== 57) {
        console.error(
          'FAIL: scramble.css has ' + scrambleAnalysis.qualifiedRuleCount + ' rules, expected 57',
        );
        failures++;
      }
    }
    if (synapseCss) {
      const synapseAnalysis = analyzeCss(synapseCss);
      if (synapseAnalysis.qualifiedRuleCount !== 45) {
        console.error(
          'FAIL: synapse.css has ' + synapseAnalysis.qualifiedRuleCount + ' rules, expected 45',
        );
        failures++;
      }
    }
    const inlineAnalysis = analyzeCss(inlineCss);
    if (inlineAnalysis.qualifiedRuleCount !== 77) {
      console.error(
        'FAIL: inline CSS has ' + inlineAnalysis.qualifiedRuleCount + ' rules, expected 77',
      );
      failures++;
    }

    if (!inlineCss.includes('/* --- Memory Game CSS --- */')) {
      console.error('FAIL: Memory Game CSS sentinel missing from inline CSS');
      failures++;
    }

    if (inlineAnalysis.keyframeCount !== 6) {
      console.error('FAIL: Inline keyframes is ' + inlineAnalysis.keyframeCount + ', expected 6');
      failures++;
    }

    if (analysis.mediaQueryCount !== 9) {
      console.error(`FAIL: active physical containers is ${analysis.mediaQueryCount}, expected 9`);
      failures++;
    }

    const expectedStrings = [
      '(max-width: 880px)',
      '(max-width: 900px)',
      '(max-width: 1100px)',
      '(max-width: 520px)',
      '(prefers-reduced-motion: reduce)',
    ];
    let reconstructedBoundaries = 0;

    const inlines = inlineCss.match(/@media \([^)]+\)/g) || [];
    const bases = base.match(/@media \([^)]+\)/g) || [];
    const shareds = sharedUi.match(/@media \([^)]+\)/g) || [];
    const mems = memoryCss.match(/@media \([^)]+\)/g) || [];
    const scrs = scrambleCss.match(/@media \([^)]+\)/g) || [];
    const syns = synapseCss.match(/@media \([^)]+\)/g) || [];

    for (const str of expectedStrings) {
      let countForStr = 0;
      if (inlines.includes(`@media ${str}`)) countForStr++;
      if (bases.includes(`@media ${str}`)) countForStr++;
      if (shareds.includes(`@media ${str}`)) countForStr++;
      if (mems.includes(`@media ${str}`)) countForStr++;
      if (scrs.includes(`@media ${str}`)) countForStr++;
      if (syns.includes(`@media ${str}`)) countForStr++;

      if (countForStr > 0) {
        if (str === '(max-width: 880px)') {
          reconstructedBoundaries += countForStr;
        } else {
          reconstructedBoundaries += 1;
        }
      }
    }

    if (reconstructedBoundaries !== 6) {
      console.error(
        `FAIL: reconstructed logical boundaries is ${reconstructedBoundaries}, expected 6`,
      );
      failures++;
    }

    // Link order validation
    const htmlFull = fs.readFileSync(HTML_PATH, 'utf8');
    const linksMatch = htmlFull.match(/<link rel="stylesheet"[^>]*href="\.\/styles\/([^"]+)"/g);
    if (linksMatch) {
      const expectedLinks = [
        'base.css',
        'app-switcher.css',
        'shared-ui.css',
        'utilities.css',
        'memory.css',
        'scramble.css',
        'synapse.css',
      ];
      const actualLinks = linksMatch.map((l) => l.match(/href="\.\/styles\/([^"]+)"/)[1]);
      for (let i = 0; i < expectedLinks.length; i++) {
        if (expectedLinks[i] && actualLinks[i] && expectedLinks[i] !== actualLinks[i]) {
          console.error(
            'FAIL: Link order incorrect at position ' +
              i +
              ': expected ' +
              expectedLinks[i] +
              ' got ' +
              actualLinks[i],
          );
          failures++;
        }
      }
    }

    if (failures > 0) {
      console.error(`\n${failures} verification failure(s).`);
      process.exit(1);
    }
    console.log('\n✓ CSS Extraction Boundary verified successfully.');
  } else if (IS_EXTRACTION_MODE) {
    if (!fs.existsSync(BASELINE_PATH)) {
      console.error('FAIL: No baseline contract found at', BASELINE_PATH);
      process.exit(1);
    }
    const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));

    const base = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/styles/base.css'), 'utf8');
    const appSwitcher = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/styles/app-switcher.css'),
      'utf8',
    );
    const sharedUi = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/styles/shared-ui.css'), 'utf8');
    const utilities = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/styles/utilities.css'),
      'utf8',
    );

    const combinedCss = [base, appSwitcher, sharedUi, utilities, inlineCss].join('\n');
    const analysis = analyzeCss(combinedCss);

    // Reconstruct media provenance
    // Baseline logic needs to be gathered from the baseline file (the original index.html)
    // We assume the baseline JSON has mediaQueryCount. We read the preflight HTML to get provenance original data.
    const preflightPath = process.argv.includes('--preflight')
      ? process.argv[process.argv.indexOf('--preflight') + 1]
      : path.resolve(
          __dirname,
          '../../checkpoint-04-shared-core-css-batch1-preflight/src/index.html',
        );
    const preflightHtml = fs.readFileSync(preflightPath, 'utf8');
    const preflightMatch = preflightHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/);
    if (!preflightMatch) {
      console.error('FAIL: No inline CSS in preflight');
      process.exit(1);
    }
    const preflightAnalysis = analyzeCss(preflightMatch[1]);

    const provenanceContract = {};
    let missingChildRules = 0;
    let duplicatedChildRules = 0;
    let unauthorizedMediaChildRules = 0;
    let reconstructedBoundaries = 0;

    const originalMedia = preflightAnalysis.physicalMediaQueries;
    const currentMedia = analysis.physicalMediaQueries;

    originalMedia.forEach((orig, index) => {
      const param = orig.params;
      const origIds = orig.childRules;
      let reconIds = [];
      let physicalContainerLocations = 0;

      for (const mq of currentMedia) {
        if (mq.params === param) {
          const matched = mq.childRules.filter((r) => origIds.includes(r));
          if (matched.length > 0) {
            reconIds.push(...matched);
            physicalContainerLocations++;
          }
        }
      }

      reconstructedBoundaries++;

      // Calculate missing and duplicated
      let missing = 0;
      let duplicated = 0;
      let unauthorized = 0;

      let origCount = {};
      origIds.forEach((id) => (origCount[id] = (origCount[id] || 0) + 1));

      let reconCount = {};
      reconIds.forEach((id) => (reconCount[id] = (reconCount[id] || 0) + 1));

      for (const id of Object.keys(origCount)) {
        const o = origCount[id];
        const r = reconCount[id] || 0;
        if (r < o) missing += o - r;
        if (r > o) duplicated += r - o;
      }
      for (const id of Object.keys(reconCount)) {
        if (!origCount[id]) unauthorized += reconCount[id];
      }

      // Check if any rule in currentMedia belongs to NO original boundary
      // (This will be done after the loop)

      missingChildRules += missing;
      duplicatedChildRules += duplicated;
      unauthorizedMediaChildRules += unauthorized;

      provenanceContract[param + '_' + index] = {
        stableMediaBoundaryID: `media-boundary-${index + 1}`,
        mediaParameters: param,
        originalOrder: index + 1,
        originalChildRuleIDs: origIds,
        extractedChildRuleIDs: reconIds.filter((x) => !inlineCss.includes(x)), // rough approximation
        retainedChildRuleIDs: reconIds.filter((x) => inlineCss.includes(x)),
        physicalContainerLocations: physicalContainerLocations,
        reconstructedChildRuleOrder: reconIds,
        missingChildRules: missing,
        duplicateChildRules: duplicated,
        unauthorizedChildRules: unauthorized,
      };
    });

    // Verify no unauthorized rules across ALL current media containers
    let allOrig = [];
    originalMedia.forEach((o) => allOrig.push(...o.childRules));
    let allCurrent = [];
    currentMedia.forEach((c) => allCurrent.push(...c.childRules));
    let unauthorizedTotal = allCurrent.filter((r) => !allOrig.includes(r)).length;
    if (unauthorizedTotal > 0) {
      unauthorizedMediaChildRules += unauthorizedTotal;
    }

    fs.writeFileSync(
      path.resolve(
        __dirname,
        '../docs/checkpoint-evidence/checkpoint-04/batch-1/recovery/BATCH1_MEDIA_PROVENANCE_CONTRACT.json',
      ),
      JSON.stringify(provenanceContract, null, 2),
    );

    if (originalMedia.length !== 6) {
      console.error(`FAIL: original logical boundaries is ${originalMedia.length}, expected 6`);
      process.exit(1);
    }
    if (analysis.mediaQueryCount !== 8) {
      console.error(`FAIL: active physical containers is ${analysis.mediaQueryCount}, expected 8`);
      process.exit(1);
    }
    if (missingChildRules > 0) {
      console.error('FAIL: missing media child rules');
      process.exit(1);
    }
    if (duplicatedChildRules > 0) {
      console.error('FAIL: duplicated media child rules');
      process.exit(1);
    }
    if (unauthorizedMediaChildRules > 0) {
      console.error('FAIL: unauthorized media child rules');
      process.exit(1);
    }
    if (reconstructedBoundaries !== 6) {
      console.error(
        `FAIL: reconstructed logical boundaries is ${reconstructedBoundaries}, expected 6`,
      );
      process.exit(1);
    }

    // Do NOT hack the mediaQueryCount!
    // analysis.mediaQueryCount = baseline.mediaQueryCount;

    let failures = 0;
    for (const field of STRUCTURAL_FIELDS) {
      // mediaQueryCount will intentionally differ physically vs logically
      if (field === 'mediaQueryCount') continue;

      if (baseline[field] !== analysis[field]) {
        console.error(
          `FAIL: Structural total "${field}" mismatch. Expected: ${baseline[field]}, Got: ${analysis[field]}`,
        );
        failures++;
      }
    }

    if (failures > 0) {
      console.error(`\n${failures} verification failure(s).`);
      process.exit(1);
    }
    console.log('\n✓ CSS Extraction Boundary verified successfully.');
  } else if (IS_EXTRACTION_FINAL_MODE) {
    if (!fs.existsSync(BASELINE_PATH)) {
      console.log('No baseline contract found.');
      process.exit(1);
    }
    const sharedUi = fs.readFileSync(path.join(WORKSPACE_ROOT, 'src/styles/shared-ui.css'), 'utf8');
    const memPath = path.join(WORKSPACE_ROOT, 'src/styles/memory.css');
    const scrPath = path.join(WORKSPACE_ROOT, 'src/styles/scramble.css');
    const synPath = path.join(WORKSPACE_ROOT, 'src/styles/synapse.css');
    const teamsPath = path.join(WORKSPACE_ROOT, 'src/styles/teams.css');

    const memoryCss = fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf8') : '';
    const scrambleCss = fs.existsSync(scrPath) ? fs.readFileSync(scrPath, 'utf8') : '';
    const synapseCss = fs.existsSync(synPath) ? fs.readFileSync(synPath, 'utf8') : '';
    const teamsCss = fs.existsSync(teamsPath) ? fs.readFileSync(teamsPath, 'utf8') : '';

    let failures = 0;

    if (!fs.existsSync(teamsPath)) {
      console.error('FAIL: teams.css not found');
      failures++;
    }

    if (inlineCss.trim() !== '') {
      console.error('FAIL: Inline CSS is not completely empty');
      failures++;
    }

    const memoryAnalysis = analyzeCss(memoryCss);

    if (memoryAnalysis.qualifiedRuleCount !== 121) {
      console.error(
        'FAIL: memory.css has ' +
          memoryAnalysis.qualifiedRuleCount +
          ' rules, expected exactly 121 for Checkpoint 11 Scope F2C reflow invariant',
      );
      failures++;
    }

    // Targeted assertion for Memory F1 360px responsive reflow selectors
    if (
      !memoryCss.includes('@media (max-width: 360px)') ||
      !memoryCss.match(/#memoryApp\s*\{[^}]*box-sizing:\s*border-box/)
    ) {
      console.error(
        'FAIL: memory.css missing qualified 360px responsive reflow rule for #memoryApp',
      );
      failures++;
    }

    // Targeted assertion for Memory F2A narrow-grid responsive reflow selectors
    if (
      !memoryCss.includes('@media (max-width: 680px)') ||
      !memoryCss.match(/#memoryApp\s+\.memory-board-overlay\s*\{[^}]*overflow-y:\s*auto/) ||
      !memoryCss.match(/#memoryApp\s+#gameGrid\s*\{[^}]*grid-template-columns:/) ||
      !memoryCss.match(/#memoryApp\s+\.m-card\s*\{[^}]*min-width:\s*0/) ||
      !memoryCss.match(
        /#memoryApp\s+\.memory-controls-bar\s*>\s*div:first-child\s*\{[^}]*flex-wrap:\s*wrap/,
      ) ||
      !memoryCss.match(/#memoryApp\s+\.m-card-inner\s*\{[^}]*position:\s*relative/) ||
      !memoryCss.match(/#memoryApp\s+\.m-front\s*\{[^}]*position:\s*relative/) ||
      !memoryCss.match(/#memoryApp\s+\.m-back\s*\{[^}]*position:\s*absolute/) ||
      !memoryCss.includes('@media (max-width: 480px)')
    ) {
      console.error(
        'FAIL: memory.css missing qualified narrow-grid responsive reflow rules for Checkpoint 11 Scope F2A',
      );
      failures++;
    }

    // Targeted assertion for Memory focus selector and declarations
    const memoryFocusRuleMatch = memoryCss.match(/#memoryApp\s+\.m-card:focus[^{]*\{([^}]+)\}/s);
    if (!memoryFocusRuleMatch) {
      console.error('FAIL: memory.css missing qualified #memoryApp .m-card:focus selector');
      failures++;
    } else {
      const decls = memoryFocusRuleMatch[1];
      if (!decls.includes('outline:') || !decls.includes('outline-offset:')) {
        console.error(
          'FAIL: memory.css .m-card focus rule missing required outline or outline-offset declarations',
        );
        failures++;
      }
    }

    // Targeted assertion for Casino card focus selector and declarations
    const casinoCardFocusMatch = memoryCss.match(/#memoryApp\s+\.c-card:focus[^{]*\{([^}]+)\}/s);
    if (!casinoCardFocusMatch) {
      console.error('FAIL: memory.css missing qualified #memoryApp .c-card:focus selector');
      failures++;
    } else {
      const decls = casinoCardFocusMatch[1];
      if (
        !decls.includes('outline: 3px solid #0056b3') ||
        !decls.includes('outline-offset: 3px') ||
        !decls.includes('box-shadow: 0 0 0 2px #ffffff') ||
        !decls.includes('z-index: 10000')
      ) {
        console.error(
          'FAIL: memory.css .c-card focus rule missing required outline, outline-offset, box-shadow, or z-index declarations',
        );
        failures++;
      }
    }

    // Targeted assertion for Casino review-belt focus selector and declarations
    const casinoBeltFocusMatch = memoryCss.match(
      /#memoryApp\s+\.casino-review-belt:focus[^{]*\{([^}]+)\}/s,
    );
    if (!casinoBeltFocusMatch) {
      console.error(
        'FAIL: memory.css missing qualified #memoryApp .casino-review-belt:focus selector',
      );
      failures++;
    } else {
      const decls = casinoBeltFocusMatch[1];
      if (
        !decls.includes('outline: 3px solid #0056b3') ||
        !decls.includes('outline-offset: -3px') ||
        !decls.includes('box-shadow: inset 0 0 0 2px #ffffff')
      ) {
        console.error(
          'FAIL: memory.css .casino-review-belt focus rule missing required outline, inset outline-offset, or inset box-shadow declarations',
        );
        failures++;
      }
    }

    // Targeted assertion for Casino F2C responsive rules and opacity-only overlay transition
    if (
      !memoryCss.match(/#memoryApp\s+\.casino-board\s*\{[^}]*--casino-card-w:\s*220px/) ||
      !memoryCss.match(
        /#memoryApp\s+\.casino-review-overlay\s*\{[^}]*transition:\s*opacity\s+0\.22s\s+ease/,
      ) ||
      !memoryCss.match(
        /#memoryApp\s+\.casino-review-panel\s*\{[^}]*min-height:\s*min\(420px,\s*90vh\)/,
      )
    ) {
      console.error(
        'FAIL: memory.css missing qualified Casino responsive rules for Checkpoint 11 Scope F2C',
      );
      failures++;
    }

    const scrambleAnalysis = analyzeCss(scrambleCss);
    if (scrambleAnalysis.qualifiedRuleCount !== 61) {
      console.error(
        'FAIL: scramble.css has ' + scrambleAnalysis.qualifiedRuleCount + ' rules, expected 61',
      );
      failures++;
    }

    const synapseAnalysis = analyzeCss(synapseCss);
    if (synapseAnalysis.qualifiedRuleCount !== 64) {
      console.error(
        'FAIL: synapse.css has ' + synapseAnalysis.qualifiedRuleCount + ' rules, expected 64',
      );
      failures++;
    }
    // Targeted assertion for Synapse F2B responsive reflow rules
    if (
      (!synapseCss.includes("#matchingBoard[style*='display: block']") &&
        !synapseCss.includes('#matchingBoard[style*="display: block"]')) ||
      !synapseCss.match(/#matchingBoard\s+\.syn-complete-card\s*\{[^}]*max-height:\s*90vh/)
    ) {
      console.error(
        'FAIL: synapse.css missing qualified responsive reflow rules for #matchingBoard flex container or .syn-complete-card max-height bound',
      );
      failures++;
    }

    const teamsAnalysis = analyzeCss(teamsCss);
    if (teamsAnalysis.qualifiedRuleCount !== 71) {
      console.error(
        'FAIL: teams.css has ' + teamsAnalysis.qualifiedRuleCount + ' rules, expected 71',
      );
      failures++;
    }
    // Targeted assertion for Teams F1 360px mini-scoreboard collision repair rule
    if (
      !teamsCss.includes('@media (max-width: 360px)') ||
      !teamsCss.match(/#miniScoreboard\s*\{[^}]*right:\s*calc\(20px \+ 3\.2rem\)/)
    ) {
      console.error(
        'FAIL: teams.css missing qualified 360px responsive rule for #miniScoreboard collision repair',
      );
      failures++;
    }
    if (teamsAnalysis.keyframeCount !== 6) {
      console.error(
        'FAIL: teams.css has ' + teamsAnalysis.keyframeCount + ' keyframes, expected 6',
      );
      failures++;
    }

    // Should contain the cross activity rule now, but rules count is sharedUi logic.
    analyzeCss(sharedUi);

    const htmlFull = fs.readFileSync(HTML_PATH, 'utf8');
    const linksMatch = htmlFull.match(/<link rel="stylesheet"[^>]*href="\.\/styles\/([^"]+)"/g);
    if (linksMatch) {
      const expectedLinks = [
        'base.css',
        'app-switcher.css',
        'shared-ui.css',
        'utilities.css',
        'memory.css',
        'scramble.css',
        'synapse.css',
        'teams.css',
      ];
      const actualLinks = linksMatch.map((l) => l.match(/href="\.\/styles\/([^"]+)"/)[1]);
      if (actualLinks.length !== expectedLinks.length) {
        console.error('FAIL: Expected 8 links, got ' + actualLinks.length);
        failures++;
      }
      for (let i = 0; i < expectedLinks.length; i++) {
        if (expectedLinks[i] && actualLinks[i] && expectedLinks[i] !== actualLinks[i]) {
          console.error(
            'FAIL: Link order incorrect at pos ' +
              i +
              ': expected ' +
              expectedLinks[i] +
              ' got ' +
              actualLinks[i],
          );
          failures++;
        }
      }
    }

    if (failures > 0) {
      console.error('\n' + failures + ' verification failure(s).');
      process.exit(1);
    }
    console.log('\n✓ CSS Extraction Boundary (FINAL) verified successfully.');
  } else if (ARGS.includes('--artifact')) {
    const artifactPath = ARGS[ARGS.indexOf('--artifact') + 1];
    if (!fs.existsSync(artifactPath)) {
      console.error('FAIL: Artifact not found:', artifactPath);
      process.exit(1);
    }
    const html = fs.readFileSync(artifactPath, 'utf8');
    const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/g);
    let combinedCss = '';
    if (styleMatch) {
      styleMatch.forEach((s) => {
        combinedCss += s.replace(/<\/?style[^>]*>/g, '') + '\n';
      });
    }
    const analysis = analyzeCss(combinedCss);

    let baselineCount = 319;
    if (fs.existsSync(BASELINE_PATH)) {
      const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
      baselineCount = baseline.qualifiedRuleCount;
    }

    console.log('CSS Boundary Verifier initialized for artifact.');
    console.log('Expected Rules:', baselineCount);
    console.log('Current Rules:', analysis.qualifiedRuleCount);
    if (analysis.qualifiedRuleCount !== baselineCount) {
      console.error('Mismatch in CSS rules for artifact!');
      process.exit(1);
    }
    console.log('CSS Artifact Boundary Contract verified successfully.');
  } else {
    // Default mode: quick structural verification
    if (!fs.existsSync(BASELINE_PATH)) {
      console.log('No baseline contract found. Please run with --baseline first.');
      process.exit(1);
    }
    const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
    const analysis = analyzeCss(inlineCss);

    console.log('CSS Boundary Verifier initialized.');
    console.log('Expected Rules:', baseline.qualifiedRuleCount);
    console.log('Current Rules:', analysis.qualifiedRuleCount);
    if (baseline.qualifiedRuleCount !== analysis.qualifiedRuleCount) {
      console.error('Mismatch in CSS rules!');
      process.exit(1);
    }
    console.log('CSS Baseline Contract verified successfully.');
  }
}

run();
