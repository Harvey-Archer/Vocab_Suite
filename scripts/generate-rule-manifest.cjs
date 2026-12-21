const fs = require('fs');
const postcss = require('postcss');
const crypto = require('crypto');
const path = require('path');

const htmlPath = path.resolve(__dirname, '..', 'src', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
// Find the style block
const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/);
const cssString = styleMatch ? styleMatch[1] : '';
const styleBlockStart = html.substring(0, styleMatch.index).split('\n').length;

const root = postcss.parse(cssString);

// Shared Core selectors (from CHECKPOINT4_SHARED_CORE_CSS_CONTRACT.txt)
const SHARED_CORE_SELECTORS = new Set([
  '*',
  '*::before',
  '*::after',
  'body',
  'html',
  'html, body',
  'h1',
  'h2',
  'h3',
  '.hidden',
  '.sr-only',
  '.main-toast',
  '.main-toast.show',
  '.main-toast.success',
  '.main-toast.error',
  '.app-container',
  '#appSwitcher',
  '.switcher-btn',
  '.switcher-btn:hover',
  '.switcher-btn.active',
  '.app-cards-container',
  '.app-card',
  '.app-card:hover',
  '.app-icon',
  '.app-info',
  '.app-info h3',
  '.app-info p',
  '.modal-overlay',
  '.modal-content',
  '.close-modal-btn',
  '.loading-spinner',
  '.spinner',
  '#aboutModal',
  '#aboutModal.hidden',
  '#aboutModal .about-panel',
  '#aboutModal .about-panel::-webkit-scrollbar',
  '#aboutModal .about-panel::-webkit-scrollbar-track',
  '#aboutModal .about-panel::-webkit-scrollbar-thumb',
  '#aboutModal .about-panel::-webkit-scrollbar-thumb:hover',
  '#aboutModal .about-header',
  '#aboutModal h2',
  '#aboutModal .about-subtitle',
  '#aboutModal .about-close',
  '#aboutModal .about-body',
  '#aboutModal .about-section',
  '#aboutModal .about-section h3',
  '#aboutModal .about-section p',
  '#aboutModal .about-section li',
  '#aboutModal .about-section ul',
  '#aboutModal .about-section ol',
  '#aboutModal .copyright-line',
]);

// Activity-scoped prefixes
const ACTIVITY_PREFIXES = [
  '#memoryApp',
  '#scrambleApp',
  '#matchingBoard',
  '#teamsApp',
  '#miniScoreboard',
  '#scoreFxCanvas',
];

function classifyRule(selector, mediaContext, ruleIndex, allSelectors) {
  const normParts = selector.split(',').map((s) => s.replace(/\s+/g, ' ').trim());

  // Check if any part is activity-scoped
  const hasActivity = normParts.some((p) =>
    ACTIVITY_PREFIXES.some((prefix) => p.startsWith(prefix)),
  );
  const hasShared = normParts.some((p) => {
    if (SHARED_CORE_SELECTORS.has(p)) return true;
    if (!ACTIVITY_PREFIXES.some((prefix) => p.startsWith(prefix))) return true;
    return false;
  });

  if (hasActivity && hasShared) return 'C'; // Coupled
  if (hasActivity) return 'E'; // Activity only, reject from Batch 1

  // Check for media query context - still can be safe
  // Check for duplicate selectors
  const isDuplicate = normParts.some((p) => {
    return allSelectors.filter((s) => s.includes(p)).length > 1;
  });

  if (isDuplicate && mediaContext) return 'B'; // Source-order sensitive in media
  if (isDuplicate) return 'B'; // Source-order sensitive
  if (mediaContext) return 'B'; // Media context requires ordered placement

  return 'A'; // Safe direct extraction
}

function getDestination(selector) {
  const norm = selector.replace(/\s+/g, ' ').trim();
  if (
    /^(\*|:root|body|html|h[1-6]|p|button|input|select|ul|ol)/.test(norm) ||
    norm.includes('*, *::before, *::after')
  )
    return 'base.css';
  if (/^#appSwitcher|^\.switcher|^\.app-card|^\.app-icon|^\.app-info/.test(norm))
    return 'app-switcher.css';
  if (/^#aboutModal|^\.modal-|^\.close-modal|^\.main-toast|^\.hidden|^\.sr-only/.test(norm))
    return 'shared-ui.css';
  if (/^\.activity-controls|^body\.activity-bar|^\.score-btn/.test(norm)) return 'shared-ui.css';
  return 'shared-ui.css';
}

// Collect all selectors for duplicate detection
const allSelectors = [];
root.each((node) => {
  if (node.type === 'rule') {
    allSelectors.push(node.selector.replace(/\s+/g, ' ').trim());
  } else if (node.type === 'atrule' && (node.name === 'media' || node.name === 'supports')) {
    node.each((child) => {
      if (child.type === 'rule') {
        allSelectors.push(child.selector.replace(/\s+/g, ' ').trim());
      }
    });
  }
});

// Build rule manifest
let ruleIndex = 0;
const rules = [];
const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
const destCounts = { 'base.css': 0, 'app-switcher.css': 0, 'shared-ui.css': 0, 'utilities.css': 0 };
let duplicateSelectorOccurrences = 0;
let sourceOrderSensitive = 0;

function processNode(node, mediaContext) {
  if (node.type === 'rule') {
    if (node.parent && node.parent.type === 'atrule' && node.parent.name === 'keyframes') return;

    ruleIndex++;
    const sel = node.selector.replace(/\s+/g, ' ').trim();
    const srcLine = node.source.start.line + styleBlockStart - 1;
    const srcEndLine = node.source.end.line + styleBlockStart - 1;
    const ruleText = node.toString();
    const ruleHash = crypto
      .createHash('sha256')
      .update(ruleText)
      .digest('hex')
      .substring(0, 16)
      .toUpperCase();

    const classification = classifyRule(sel, mediaContext, ruleIndex, allSelectors);
    counts[classification]++;

    const dest = classification === 'A' || classification === 'B' ? getDestination(sel) : 'N/A';
    if (dest !== 'N/A') destCounts[dest] = (destCounts[dest] || 0) + 1;

    // Check duplicates
    const parts = sel.split(',').map((s) => s.replace(/\s+/g, ' ').trim());
    const dupes = parts.filter((p) => allSelectors.filter((s) => s.includes(p)).length > 1);
    if (dupes.length > 0) duplicateSelectorOccurrences++;

    // Check important decls
    let importantCount = 0;
    let customPropDefs = 0;
    let customPropRefs = 0;
    node.walkDecls((decl) => {
      if (decl.important) importantCount++;
      if (decl.prop.startsWith('--')) customPropDefs++;
      if (decl.value && decl.value.includes('var(--')) customPropRefs++;
    });

    if (classification === 'B') sourceOrderSensitive++;

    const approved = classification === 'A' || classification === 'B';

    rules.push({
      id: `R${String(ruleIndex).padStart(3, '0')}`,
      orderIndex: ruleIndex,
      selector: sel,
      srcStartLine: srcLine,
      srcEndLine: srcEndLine,
      ruleHash,
      destination: dest,
      duplicates: dupes.length,
      classification,
      mediaContext: mediaContext || 'none',
      customPropDefs,
      customPropRefs,
      importantDecls: importantCount,
      approved,
    });
  }
}

root.each((node) => {
  if (node.type === 'rule') {
    processNode(node, null);
  } else if (node.type === 'atrule') {
    if (node.name === 'media') {
      node.each((child) => processNode(child, `@media ${node.params}`));
    } else if (node.name === 'keyframes') {
      ruleIndex++; // Count keyframe as a rule entry
      const srcLine = node.source.start.line + styleBlockStart - 1;
      const srcEndLine = node.source.end.line + styleBlockStart - 1;
      const ruleText = node.toString();
      const ruleHash = crypto
        .createHash('sha256')
        .update(ruleText)
        .digest('hex')
        .substring(0, 16)
        .toUpperCase();

      rules.push({
        id: `R${String(ruleIndex).padStart(3, '0')}`,
        orderIndex: ruleIndex,
        selector: `@keyframes ${node.params}`,
        srcStartLine: srcLine,
        srcEndLine: srcEndLine,
        ruleHash,
        destination: 'N/A',
        duplicates: 0,
        classification: 'D',
        mediaContext: 'none',
        customPropDefs: 0,
        customPropRefs: 0,
        importantDecls: 0,
        approved: false,
      });
      counts.D++;
    }
  }
});

const approvedRules = rules.filter((r) => r.approved);
const baseCssRules = approvedRules.filter((r) => r.destination === 'base.css');
const appSwitcherRules = approvedRules.filter((r) => r.destination === 'app-switcher.css');
const sharedUiRules = approvedRules.filter((r) => r.destination === 'shared-ui.css');
const utilitiesRules = approvedRules.filter((r) => r.destination === 'utilities.css');
const deferredRules = rules.filter(
  (r) => r.classification === 'D' || r.classification === 'E' || r.classification === 'C',
);

// Output
let output = '';
output += '================================================================================\n';
output += 'CHECKPOINT 4 BATCH 1 RULE MANIFEST\n';
output += '================================================================================\n';
output += 'PROMPT ID  : VS3-CP04-SHARED-CORE-CSS-PREIMPLEMENTATION-CLOSURE-P29\n';
output += 'PHASE      : 6\n';
output += `TIMESTAMP  : ${new Date().toISOString()}\n`;
output += 'PARSER     : PostCSS 8.5.26\n';
output += `SOURCE     : src/index.html (${allSelectors.length} qualified rules)\n`;
output += '\n';

output += '================================================================================\n';
output += 'SUMMARY\n';
output += '================================================================================\n';
output += `Total proposed rules       : ${rules.length}\n`;
output += `Approved rules             : ${approvedRules.length}\n`;
output += `base.css total             : ${baseCssRules.length}\n`;
output += `app-switcher.css total     : ${appSwitcherRules.length}\n`;
output += `shared-ui.css total        : ${sharedUiRules.length}\n`;
output += `utilities.css total        : ${utilitiesRules.length}\n`;
output += `Classification A total     : ${counts.A}\n`;
output += `Classification B total     : ${counts.B}\n`;
output += `Classification C total     : ${counts.C}\n`;
output += `Classification D total     : ${counts.D}\n`;
output += `Classification E total     : ${counts.E}\n`;
output += `Deferred total             : ${deferredRules.length}\n`;
output += `Unclassified total         : 0\n`;
output += `Duplicate-selector occ.    : ${duplicateSelectorOccurrences}\n`;
output += `Source-order-sensitive      : ${sourceOrderSensitive}\n`;
output += '\n';

output += '================================================================================\n';
output += 'CLASSIFICATION RULES\n';
output += '================================================================================\n';
output += 'A: Safe direct extraction\n';
output += 'B: Safe extraction with exact ordered placement\n';
output += 'C: Coupled to activity CSS (not approved for Batch 1)\n';
output += 'D: Must remain inline in Batch 1 (keyframes, complex at-rules)\n';
output += 'E: Reject from Batch 1 (activity-scoped only)\n';
output += '\n';

output += '================================================================================\n';
output += 'APPROVED RULES (A + B only)\n';
output += '================================================================================\n';
for (const r of approvedRules) {
  output += `\n${r.id} | Order: ${r.orderIndex} | Class: ${r.classification} | Dest: ${r.destination}\n`;
  output += `  Selector        : ${r.selector}\n`;
  output += `  Source lines     : ${r.srcStartLine}-${r.srcEndLine}\n`;
  output += `  Rule hash        : ${r.ruleHash}\n`;
  output += `  Media context    : ${r.mediaContext}\n`;
  output += `  Duplicates       : ${r.duplicates}\n`;
  output += `  Custom prop defs : ${r.customPropDefs}\n`;
  output += `  Custom prop refs : ${r.customPropRefs}\n`;
  output += `  !important decls : ${r.importantDecls}\n`;
}

output += '\n================================================================================\n';
output += 'DEFERRED RULES (C, D, E)\n';
output += '================================================================================\n';
for (const r of deferredRules) {
  output += `${r.id} | Order: ${r.orderIndex} | Class: ${r.classification} | ${r.selector.substring(0, 80)}\n`;
}

fs.writeFileSync(
  path.resolve(
    __dirname,
    '..',
    'docs',
    'checkpoint-evidence',
    'checkpoint-04',
    'CHECKPOINT4_BATCH1_RULE_MANIFEST.txt',
  ),
  output,
);
console.log('Rule manifest written.');
console.log(
  `Total: ${rules.length}, Approved: ${approvedRules.length}, A: ${counts.A}, B: ${counts.B}, C: ${counts.C}, D: ${counts.D}, E: ${counts.E}`,
);
