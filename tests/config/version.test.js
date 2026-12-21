import { describe, it, expect } from 'vitest';
import { VERSION } from '../../src/config/version.js';
import fs from 'fs';
import path from 'path';

describe('Version Configuration', () => {
  it('migration version equals 3.1.1', () => {
    expect(VERSION.MIGRATION_VERSION).toBe('3.1.1');
  });

  it('release date has the intended value', () => {
    expect(VERSION.RELEASE_DATE).toBe('2026-12-21');
  });

  it('human label matches release tag', () => {
    expect(VERSION.HUMAN_LABEL).toBe('v3.1.1');
  });

  it('application display name is nonempty', () => {
    expect(VERSION.DISPLAY_NAME.length).toBeGreaterThan(0);
    expect(VERSION.DISPLAY_NAME).toBe('Classroom Vocabulary Game Suite');
  });

  it('version metadata object is frozen or read-only', () => {
    expect(Object.isFrozen(VERSION)).toBe(true);
  });

  it('package.json version and configuration version agree', () => {
    const pkgJsonPath = path.resolve(__dirname, '../../package.json');
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    expect(pkgJson.version).toBe(VERSION.MIGRATION_VERSION);
  });

  it('legacy compatibility identifiers remain unchanged where required', () => {
    expect(VERSION.LEGACY_COMPAT_VERSION).toBe('2.6.6-synapse-path-horizontal-fix');
    expect(VERSION.APP_MARKER).toBe('VocabSuite');
  });
});
