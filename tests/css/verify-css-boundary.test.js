/* global require */
import { describe, it, expect } from 'vitest';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import postcss from 'postcss';

const BASELINE_PATH = path.resolve(
  __dirname,
  '../../docs/checkpoint-evidence/checkpoint-04/CHECKPOINT4_CSS_BASELINE_CONTRACT.json',
);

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

describe('verify-css-boundary', () => {
  it('should have all required fields in the baseline contract', () => {
    const contract = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
    for (const field of REQUIRED_FIELDS) {
      expect(contract).toHaveProperty(field);
    }
  });

  it('should verify the baseline contract successfully via script', () => {
    const scriptPath = path.resolve(__dirname, '../../scripts/verify-css-boundary.cjs');
    let error = null;
    try {
      execSync(
        `node ${scriptPath} --baseline --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html`,
        { encoding: 'utf8' },
      );
    } catch (e) {
      error = e;
    }
    expect(error).toBeNull();
  });

  it('should verify the default mode successfully via script', () => {
    const scriptPath = path.resolve(__dirname, '../../scripts/verify-css-boundary.cjs');
    let error = null;
    try {
      execSync(
        `node ${scriptPath} --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html`,
        { encoding: 'utf8' },
      );
    } catch (e) {
      error = e;
    }
    expect(error).toBeNull();
  });

  it.skip('should verify the extraction mode successfully via script', () => {
    const scriptPath = path.resolve(__dirname, '../../scripts/verify-css-boundary.cjs');
    let error = null;
    try {
      execSync(`node ${scriptPath} --extraction batch-3`, { encoding: 'utf8' });
    } catch (e) {
      error = e;
    }
    expect(error).toBeNull();
  });

  it('should accurately count complex var() references', () => {
    // This tests the robust var() counting definition:
    // - multiple var() references in one declaration (2)
    // - a fallback value containing var() (1 nested)
    // Total for this string should be 3.
    const css = `.test { color: var(--first, var(--second)); background: var(--third); }`;
    // postcss is imported at the top
    const root = postcss.parse(css);
    let count = 0;
    root.walkDecls((decl) => {
      if (decl.value && decl.value.includes('var(')) {
        const varStarts = [...decl.value.matchAll(/var\(/g)];
        if (varStarts.length > 0) count += varStarts.length;
      }
    });
    expect(count).toBe(3);
  });
});

describe('Batch 3 Extraction Verification', () => {
  const batch3FinalDir = path.resolve(
    process.cwd(),
    '../checkpoint-04-synapse-css-batch3-final/src',
  );
  const preflightPath = path.resolve(
    process.cwd(),
    '../checkpoint-04-synapse-css-batch3-preflight/src/index.html',
  );

  // Helper to setup isolated workspace
  const setupIsolatedWorkspace = (sourceDir = path.resolve(__dirname, '../../src')) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vs3-batch2-test-'));
    fs.mkdirSync(path.join(tempDir, 'src'));
    fs.mkdirSync(path.join(tempDir, 'src/styles'));

    // Copy necessary files
    const srcFiles = ['index.html'];
    const styleFiles = [
      'base.css',
      'app-switcher.css',
      'shared-ui.css',
      'utilities.css',
      'memory.css',
      'scramble.css',
      'synapse.css',
    ];

    srcFiles.forEach((f) => fs.copyFileSync(path.join(sourceDir, f), path.join(tempDir, 'src', f)));
    styleFiles.forEach((f) =>
      fs.copyFileSync(path.join(sourceDir, 'styles', f), path.join(tempDir, 'src/styles', f)),
    );

    return tempDir;
  };

  const runVerifier = (tempDir) => {
    const scriptPath = path.resolve(__dirname, '../../scripts/verify-css-boundary.cjs');
    return execSync(
      `node ${scriptPath} --extraction batch-3 --workspace ${tempDir} --preflight ${preflightPath}`,
      { stdio: 'pipe' },
    );
  };

  it('1. Batch 3 extraction passes against the preflight snapshot', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      expect(() => runVerifier(tempDir)).not.toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('2. Missing Memory record fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const memPath = path.join(tempDir, 'src/styles/memory.css');
      const memoryCss = fs.readFileSync(memPath, 'utf8');
      fs.writeFileSync(memPath, memoryCss.replace('#memoryApp {', ''));
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('3. Duplicate Scramble record fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const scrPath = path.join(tempDir, 'src/styles/scramble.css');
      const scrambleCss = fs.readFileSync(scrPath, 'utf8');
      fs.writeFileSync(scrPath, scrambleCss + '\n#scrambleApp { color: red; }');
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('4. Unauthorized retained-rule movement fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const memPath = path.join(tempDir, 'src/styles/memory.css');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      const memoryCss = fs.readFileSync(memPath, 'utf8');
      fs.writeFileSync(idxPath, indexHtml.replace('.app {', ''));
      fs.writeFileSync(memPath, memoryCss + '\n.app { width: 100%; }');
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('5. Memory sentinel removal fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      fs.writeFileSync(idxPath, indexHtml.replace('/* --- Memory Game CSS --- */', ''));
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('6. Keyframe movement fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const memPath = path.join(tempDir, 'src/styles/memory.css');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      const memoryCss = fs.readFileSync(memPath, 'utf8');
      // Move a keyframe from index.html to memory.css
      const kfMatch = indexHtml.match(/@keyframes [^{]+{[^}]+}/);
      if (kfMatch) {
        fs.writeFileSync(idxPath, indexHtml.replace(kfMatch[0], ''));
        fs.writeFileSync(memPath, memoryCss + '\n' + kfMatch[0]);
      }
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('7. Reduced-motion movement fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const memPath = path.join(tempDir, 'src/styles/memory.css');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      const memoryCss = fs.readFileSync(memPath, 'utf8');
      // Move reduced motion from index.html to memory.css
      const rmMatch = indexHtml.match(/@media \(prefers-reduced-motion: reduce\)[^{]*{[^}]+}/);
      if (rmMatch) {
        fs.writeFileSync(idxPath, indexHtml.replace(rmMatch[0], ''));
        fs.writeFileSync(memPath, memoryCss + '\n' + rmMatch[0]);
      }
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('8. Incorrect link order fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      // Swap memory and scramble links
      const s1 = '<link rel="stylesheet" href="./styles/memory.css" />';
      const s2 = '<link rel="stylesheet" href="./styles/scramble.css" />';
      fs.writeFileSync(
        idxPath,
        indexHtml.replace(s1, 'TEMP_LINK').replace(s2, s1).replace('TEMP_LINK', s2),
      );
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('9. Incorrect physical-media total fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      fs.writeFileSync(
        idxPath,
        indexHtml.replace('<style>', '<style>\n@media (max-width: 1px) { .test { color: blue; } }'),
      );
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('11. Removing the Synapse 880px child group fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/styles/synapse.css');
      let indexHtml = fs.readFileSync(idxPath, 'utf8');
      indexHtml = indexHtml.replace(
        /@media \(max-width: 880px\) \{[^}]*#matchingBoard \.syn-controls[^}]*\}/g,
        '',
      );
      fs.writeFileSync(idxPath, indexHtml);
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('12. Removing the Teams/Casino 880px child group fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const p = path.join(tempDir, 'src/styles/shared-ui.css');
      let css = fs.readFileSync(p, 'utf8');
      css = css.replace(/@media \(max-width: 880px\) \{[^}]*\.syn-hud[^}]*\}/g, '');
      fs.writeFileSync(p, css);
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('13. Moving a Synapse child into the Teams/Casino boundary fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/styles/synapse.css');
      const sharedPath = path.join(tempDir, 'src/styles/shared-ui.css');
      let indexHtml = fs.readFileSync(idxPath, 'utf8');
      let sharedCss = fs.readFileSync(sharedPath, 'utf8');

      // Remove .syn-controls from index
      indexHtml = indexHtml.replace(/#matchingBoard \.syn-controls\s*\{[^}]*\}/, '');
      fs.writeFileSync(idxPath, indexHtml);

      // Add .syn-controls to shared-ui's 880px
      sharedCss = sharedCss.replace(
        /(@media \(max-width: 880px\) \{[\s\S]*?\.syn-hud)/,
        '$1\n#matchingBoard .syn-controls { display: none; }',
      );
      fs.writeFileSync(sharedPath, sharedCss);

      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('14. Moving a Teams/Casino child into the Synapse boundary fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/styles/synapse.css');
      const sharedPath = path.join(tempDir, 'src/styles/shared-ui.css');
      let indexHtml = fs.readFileSync(idxPath, 'utf8');
      let sharedCss = fs.readFileSync(sharedPath, 'utf8');

      // Remove .syn-hud from shared-ui
      sharedCss = sharedCss.replace(/\.syn-hud\s*\{[^}]*\}/, '');
      fs.writeFileSync(sharedPath, sharedCss);

      // Add .syn-hud to index's 880px
      indexHtml = indexHtml.replace(
        /(@media \(max-width: 880px\) \{[\s\S]*?#matchingBoard)/,
        '$1\n.syn-hud { display: none; }',
      );
      fs.writeFileSync(idxPath, indexHtml);

      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('15. Collapsing both 880px logical groups fails', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const sharedPath = path.join(tempDir, 'src/styles/shared-ui.css');
      let indexHtml = fs.readFileSync(idxPath, 'utf8');
      let sharedCss = fs.readFileSync(sharedPath, 'utf8');

      // Extract the 880px content from shared-ui
      const match = sharedCss.match(/@media \(max-width: 880px\) \{([\s\S]*?)\}/);
      if (match) {
        // Remove it from shared-ui completely
        sharedCss = sharedCss.replace(match[0], '');
        fs.writeFileSync(sharedPath, sharedCss);

        // Add its rules into index's 880px
        indexHtml = indexHtml.replace(
          /(@media \(max-width: 880px\) \{[\s\S]*?)\}/,
          '$1\n' + match[1] + '\n}',
        );
        fs.writeFileSync(idxPath, indexHtml);
      }

      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('10. Logical-media reconstruction remains six', () => {
    const tempDir = setupIsolatedWorkspace(batch3FinalDir);
    try {
      const idxPath = path.join(tempDir, 'src/index.html');
      const indexHtml = fs.readFileSync(idxPath, 'utf8');
      // Duplicate an existing logical media container's parameter but don't add the rules
      fs.writeFileSync(
        idxPath,
        indexHtml.replace(
          '<style>',
          '<style>\n@media (max-width: 520px) { .test2 { color: blue; } }',
        ),
      );
      expect(() => runVerifier(tempDir)).toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
});

describe('Final Extraction Verification', () => {
  it('should verify the final extraction mode successfully via script', () => {
    const scriptPath = path.resolve(__dirname, '../../scripts/verify-css-boundary.cjs');
    let error = null;
    try {
      require('child_process').execSync(`node ${scriptPath} --extraction final`, {
        encoding: 'utf8',
      });
    } catch (e) {
      error = e;
    }
    expect(error).toBeNull();
  });
});
