const fs = require('fs');
const { Buffer } = require('buffer');
const path = require('path');
const postcss = require('postcss');
const crypto = require('crypto');

const htmlPath = path.resolve(__dirname, '..', 'src', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

// Extract inline CSS from <style> tags
const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
let allCss = '';
let styleBlockCount = 0;
let firstStyleStart = -1;
let match;
while ((match = styleRegex.exec(html)) !== null) {
  styleBlockCount++;
  allCss += match[1] + '\n';
  if (firstStyleStart === -1) firstStyleStart = match.index;
}

const rawInlineCssBytes = Buffer.byteLength(allCss, 'utf8');
const rawInlineCssLines = allCss.split('\n').length;
const rawInlineCssSha256 = crypto.createHash('sha256').update(allCss).digest('hex').toUpperCase();

// Parse with PostCSS
const root = postcss.parse(allCss);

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
    if (decl.value && decl.value.includes('var(--')) {
      const refs = decl.value.match(/var\(--[^)]+\)/g);
      if (refs) customPropertyReferenceCount += refs.length;
    }
    if (decl.important) importantDeclarationCount++;
    if (decl.value && /url\(/i.test(decl.value)) {
      const urls = decl.value.match(/url\(/gi);
      if (urls) urlReferenceCount += urls.length;
    }
    if (/^font(-family)?$/.test(decl.prop)) fontReferenceCount++;
  });
}

root.each((node) => {
  if (node.type === 'rule') {
    qualifiedRuleCount++;
    const selText = node.selector.replace(/\s+/g, ' ').trim();
    orderedSelectors.push(selText);
    // Count comma-separated selectors
    const parts = node.selector.split(',');
    selectorCount += parts.length;
    // Track duplicates
    parts.forEach((p) => {
      const norm = p.replace(/\s+/g, ' ').trim();
      duplicateSelectorMap[norm] = (duplicateSelectorMap[norm] || 0) + 1;
    });
    countDecls(node);
  } else if (node.type === 'atrule') {
    if (node.name === 'media') {
      mediaQueryCount++;
      node.each((child) => {
        if (child.type === 'rule') {
          qualifiedRuleCount++;
          const selText = child.selector.replace(/\s+/g, ' ').trim();
          orderedSelectors.push(selText);
          const parts = child.selector.split(',');
          selectorCount += parts.length;
          parts.forEach((p) => {
            const norm = p.replace(/\s+/g, ' ').trim();
            duplicateSelectorMap[norm] = (duplicateSelectorMap[norm] || 0) + 1;
          });
          countDecls(child);
        }
      });
    } else if (node.name === 'supports') {
      supportsRuleCount++;
      node.each((child) => {
        if (child.type === 'rule') {
          qualifiedRuleCount++;
          const selText = child.selector.replace(/\s+/g, ' ').trim();
          orderedSelectors.push(selText);
          const parts = child.selector.split(',');
          selectorCount += parts.length;
          parts.forEach((p) => {
            const norm = p.replace(/\s+/g, ' ').trim();
            duplicateSelectorMap[norm] = (duplicateSelectorMap[norm] || 0) + 1;
          });
          countDecls(child);
        }
      });
    } else if (node.name === 'keyframes') {
      keyframeCount++;
      // Count keyframe blocks and their declarations
      node.each((child) => {
        if (child.type === 'rule') {
          countDecls(child);
        }
      });
    }
  }
});

// Duplicates: selectors appearing >1 time
let duplicateSelectorCount = 0;
for (const count of Object.values(duplicateSelectorMap)) {
  if (count > 1) duplicateSelectorCount += count;
}

// Compute normalized rule order SHA-256
const normalizedRuleOrderSha256 = crypto
  .createHash('sha256')
  .update(orderedSelectors.join('\n'))
  .digest('hex')
  .toUpperCase();

// Get PostCSS version
const postcssVersion = postcss([]).version || require('postcss/package.json').version;

const sourceFileSha256 = crypto
  .createHash('sha256')
  .update(fs.readFileSync(htmlPath))
  .digest('hex')
  .toUpperCase();

// Find opening and closing boundaries
const lines = html.split('\n');
let openingBoundary = '';
let closingBoundary = '';
for (let i = 0; i < lines.length; i++) {
  if (/<style/i.test(lines[i]) && openingBoundary === '') {
    openingBoundary = `Line ${i + 1}: ${lines[i].trim().substring(0, 80)}`;
  }
  if (/<\/style>/i.test(lines[i])) {
    closingBoundary = `Line ${i + 1}: ${lines[i].trim().substring(0, 80)}`;
  }
}

const result = {
  schemaVersion: '2.0',
  generatedByPrompt: 'VS3-CP04-SHARED-CORE-CSS-PREIMPLEMENTATION-CLOSURE-P29',
  sourcePath: 'src/index.html',
  sourceFileSha256,
  styleBlockCount,
  openingBoundary,
  closingBoundary,
  inlineCssBytes: rawInlineCssBytes,
  inlineCssLines: rawInlineCssLines,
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
  normalizedRuleOrderSha256,
  rawInlineCssSha256,
  parser: 'postcss',
  parserVersion: postcssVersion,
  countingDefinitions: {
    qualifiedRuleCount:
      'Count of CSS rule nodes (type=rule) at top level and inside @media/@supports. Excludes @keyframes internal blocks.',
    selectorCount:
      'Count of individual selectors after splitting each rule selector by comma. e.g. "a, b" = 2 selectors.',
    declarationCount:
      'Count of all property:value declarations across all rule nodes including those inside @media, @supports, and @keyframes blocks.',
    mediaQueryCount: 'Count of @media at-rule nodes at the top level.',
    supportsRuleCount: 'Count of @supports at-rule nodes at the top level.',
    keyframeCount: 'Count of @keyframes at-rule nodes at the top level.',
    customPropertyDefinitionCount: 'Count of declarations where prop starts with "--".',
    customPropertyReferenceCount: 'Count of var(--...) references in declaration values.',
    importantDeclarationCount: 'Count of declarations with !important.',
    urlReferenceCount: 'Count of url() references in declaration values.',
    fontReferenceCount: 'Count of declarations with prop "font" or "font-family".',
    duplicateSelectorCount:
      'Count of individual selectors (after comma split) that appear more than once across all rules. Counts all occurrences.',
    normalizedRuleOrderSha256:
      'SHA-256 of all rule selectors (normalized whitespace, trimmed) joined by newline, in source order.',
    rawInlineCssSha256:
      'SHA-256 of the raw concatenated CSS text extracted from all <style> blocks.',
  },
  orderedSelectors,
};

console.log(JSON.stringify(result, null, 2));
