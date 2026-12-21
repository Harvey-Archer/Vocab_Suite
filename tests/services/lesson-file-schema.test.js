import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import {
  LessonFileService,
  LESSON_SCHEMA_VERSION,
  SUPPORTED_SCRAMBLE_DIFFICULTIES,
  validateAndMigrateLesson,
  buildLessonExportPayload,
  commitLessonImport,
} from '../../src/services/lesson-file.js';
import { createLessonState } from '../../src/state/lesson-state.js';
import { STORAGE_KEYS } from '../../src/config/storage-keys.js';
import { VERSION } from '../../src/config/version.js';

const FIXTURES_DIR = path.resolve(__dirname, '../../baseline/fixtures');
const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function readFixtureJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, relPath), 'utf8'));
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    readString(key, defaultValue = null) {
      return map.has(key) ? map.get(key) : defaultValue;
    },
    readJson(key, defaultValue = null) {
      if (!map.has(key)) return defaultValue;
      return JSON.parse(map.get(key));
    },
    writeJson(key, value) {
      map.set(key, JSON.stringify(value));
      return true;
    },
    writeString(key, value) {
      map.set(key, String(value));
      return true;
    },
    remove(key) {
      map.delete(key);
      return true;
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

describe('CP12B Schema Definition, Validation & Migration', () => {
  it('UT-SCH-01: migrates all valid V2.6.6 lesson fixtures to schemaVersion 1 without mutating input', () => {
    const cases = [
      { rel: 'lesson-v2.6.6-small.json', count: 1 },
      { rel: 'lesson-v2.6.6-multi-round.json', count: 12 },
      { rel: 'lesson-v2.6.6-special-characters.json', count: 2 },
      { rel: 'authentic/lesson-v2.6.6-ui-export-small.json', count: 1 },
    ];

    expect(LESSON_SCHEMA_VERSION).toBe(1);
    expect(SUPPORTED_SCRAMBLE_DIFFICULTIES).toEqual(['easy', 'medium', 'hard']);

    for (const c of cases) {
      const raw = readFixtureJson(c.rel);
      const snapshotBefore = JSON.stringify(raw);
      const migrated = validateAndMigrateLesson(raw);

      expect(JSON.stringify(raw)).toBe(snapshotBefore);
      expect(migrated.app).toBe(VERSION.APP_MARKER);
      expect(migrated.schemaVersion).toBe(1);
      expect(migrated.pairs).toHaveLength(c.count);
      expect(migrated.meta).toEqual({
        migratedFromLegacy: true,
        deduplicatedIds: 0,
      });

      if (c.rel === 'lesson-v2.6.6-special-characters.json') {
        expect(migrated.pairs[0].vocab).toBe('¡Hola! ¿Cómo estás?');
        expect(migrated.pairs[1].vocab).toBe('こんにちは');
        expect(migrated.scrambleExtraWords).toEqual(['ñ', 'ç', 'ä']);
        expect(migrated.scrambleDifficulty).toBe('hard');
      }
    }
  });

  it('UT-SCH-02: accepts minimal legacy payload omitting optional fields while preserving pictureDescription', () => {
    const raw = {
      app: 'VocabSuite',
      pairs: [
        {
          id: 'p1',
          imgData: PNG_DATA_URL,
          vocab: 'Word 1',
          pictureDescription: 'Picture of Word 1',
        },
        {
          id: 'p2',
          imgData: PNG_DATA_URL,
          vocab: '',
        },
      ],
    };

    const migrated = validateAndMigrateLesson(raw);
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.version).toBe(VERSION.LEGACY_COMPAT_VERSION);
    expect(migrated.exportDate).toBeNull();
    expect(migrated.pairs[0].pictureDescription).toBe('Picture of Word 1');
    expect('pictureDescription' in migrated.pairs[1]).toBe(false);
    expect(migrated.scrambleExtraWords).toBeUndefined();
    expect(migrated.scrambleDifficulty).toBeUndefined();
  });

  it('UT-SCH-03: buildLessonExportPayload emits schemaVersion 1 + V2.6.6 keys and round-trips cleanly', () => {
    const exported = buildLessonExportPayload({
      pairs: [
        {
          id: 'p1',
          imgData: PNG_DATA_URL,
          vocab: 'Apple',
          pictureDescription: 'Red apple on white background',
        },
      ],
      scrambleExtraWords: ['bonus', 123],
      scrambleDifficulty: 'hard',
      exportDate: '2026-12-18T00:00:00.000Z',
    });

    expect(Object.keys(exported)).toEqual([
      'app',
      'schemaVersion',
      'version',
      'exportDate',
      'pairs',
      'scrambleExtraWords',
      'scrambleDifficulty',
    ]);
    expect(exported.app).toBe('VocabSuite');
    expect(exported.schemaVersion).toBe(1);
    expect(exported.version).toBe('2.6.6-synapse-path-horizontal-fix');
    expect(exported.scrambleExtraWords).toEqual(['bonus']);
    expect(exported.scrambleDifficulty).toBe('hard');

    const reimported = validateAndMigrateLesson(exported);
    expect(reimported.meta.migratedFromLegacy).toBe(false);
    expect(reimported.pairs[0].pictureDescription).toBe('Red apple on white background');
    expect(reimported.scrambleExtraWords).toEqual(['bonus']);
    expect(reimported.scrambleDifficulty).toBe('hard');
  });

  it('UT-SCH-04: deterministically deduplicates legacy duplicate pair IDs without colliding with existing IDs', () => {
    const raw = {
      app: 'VocabSuite',
      pairs: [
        { id: 'dup', imgData: PNG_DATA_URL, vocab: 'A' },
        { id: 'dup', imgData: PNG_DATA_URL, vocab: 'B' },
        { id: 'dup_dup_2', imgData: PNG_DATA_URL, vocab: 'C' },
      ],
    };

    const migrated = validateAndMigrateLesson(raw);
    expect(migrated.pairs).toHaveLength(3);
    expect(migrated.pairs.map((p) => p.id)).toEqual(['dup', 'dup_dup_3', 'dup_dup_2']);
    expect(migrated.meta.deduplicatedIds).toBe(1);
  });

  it('UT-SCH-05: rejects duplicate pair IDs in strict schemaVersion 1 payloads', () => {
    const raw = {
      app: 'VocabSuite',
      schemaVersion: 1,
      pairs: [
        { id: 'p1', imgData: PNG_DATA_URL, vocab: 'A' },
        { id: 'p1', imgData: PNG_DATA_URL, vocab: 'B' },
      ],
    };

    expect(() => validateAndMigrateLesson(raw)).toThrow(/Duplicate pair id/i);
  });

  it('UT-SCH-06: rejects unsupported future, zero, negative, float, string, and null schemaVersion values', () => {
    const basePairs = [{ id: 'p1', imgData: PNG_DATA_URL, vocab: 'Apple' }];
    for (const [val, pattern] of [
      [2, /Unsupported lesson schemaVersion: 2/],
      [99, /Unsupported lesson schemaVersion: 99/],
      [0, /Unsupported lesson schemaVersion: 0/],
      [-1, /Unsupported lesson schemaVersion: -1/],
      [1.5, /Invalid schemaVersion/],
      ['1', /Invalid schemaVersion/],
      [null, /Invalid schemaVersion/],
    ]) {
      expect(() =>
        validateAndMigrateLesson({ app: 'VocabSuite', schemaVersion: val, pairs: basePairs }),
      ).toThrow(pattern);
    }
  });

  it('UT-SCH-07: rejects invalid JSON, non-object roots, empty pairs, null elements, and all baseline malformed fixtures', () => {
    const invalidJson = fs.readFileSync(
      path.join(FIXTURES_DIR, 'malformed-lessons/invalid-json.json'),
      'utf8',
    );
    expect(() => LessonFileService.parseJson(invalidJson)).toThrow(SyntaxError);

    expect(() =>
      validateAndMigrateLesson(readFixtureJson('malformed-lessons/wrong-app-field.json')),
    ).toThrow(/Invalid file format/i);
    expect(() =>
      validateAndMigrateLesson(readFixtureJson('malformed-lessons/pairs-missing-imgdata.json')),
    ).toThrow(/Invalid pair/i);
    expect(() =>
      validateAndMigrateLesson(readFixtureJson('malformed-lessons/pairs-not-array.json')),
    ).toThrow(/pairs must be an array/i);

    for (const root of [null, [], 'str', 42]) {
      expect(() => validateAndMigrateLesson(root)).toThrow(/root value must be a JSON object/i);
    }
    expect(() => validateAndMigrateLesson({ app: 'VocabSuite', pairs: [] })).toThrow(
      /No valid vocabulary pairs found/i,
    );
    expect(() => validateAndMigrateLesson({ app: 'VocabSuite', pairs: [null] })).toThrow(
      /Invalid pair at index 0/i,
    );
  });

  it('UT-SCH-08: rejects unsafe imgData URLs and malformed pair fields', () => {
    const badPairs = [
      { id: 'p1', imgData: 'https://example.com/a.png', vocab: 'A' },
      { id: 'p1', imgData: 'javascript:alert(1)', vocab: 'A' },
      { id: 'p1', imgData: 'data:text/html;base64,PGgxPkZha2U8L2gxPg==', vocab: 'A' },
      { id: 'p1', imgData: 'data:image/png;base64,', vocab: 'A' },
      { id: 'p1', imgData: 'data:image/png;base64,AA==" onerror="alert(1)', vocab: 'A' },
      { id: 'p1', imgData: PNG_DATA_URL, vocab: 123 },
      { id: 'p1', imgData: PNG_DATA_URL, vocab: null },
      { id: '', imgData: PNG_DATA_URL, vocab: 'A' },
      { id: 123, imgData: PNG_DATA_URL, vocab: 'A' },
      { id: 'p1', imgData: PNG_DATA_URL, vocab: 'A', pictureDescription: 42 },
    ];

    for (const pair of badPairs) {
      expect(() => validateAndMigrateLesson({ app: 'VocabSuite', pairs: [pair] })).toThrow();
    }
  });

  it('UT-SCH-09: rejects malformed scrambleExtraWords and scrambleDifficulty', () => {
    const validPair = { id: 'p1', imgData: PNG_DATA_URL, vocab: 'Apple' };
    for (const extra of ['not-an-array', null, ['ok', 42]]) {
      expect(() =>
        validateAndMigrateLesson({
          app: 'VocabSuite',
          pairs: [validPair],
          scrambleExtraWords: extra,
        }),
      ).toThrow(/scrambleExtraWords/i);
    }

    for (const diff of ['extreme', '', 2, null]) {
      expect(() =>
        validateAndMigrateLesson({
          app: 'VocabSuite',
          pairs: [validPair],
          scrambleDifficulty: diff,
        }),
      ).toThrow(/scrambleDifficulty/i);
    }
  });
});

describe('CP12B LessonState PictureDescription & Transactional Rollback', () => {
  it('UT-TX-01: preserves pictureDescription and supports createSnapshot/restoreSnapshot including null initial lesson', () => {
    const state = createLessonState();
    const initialSnap = state.createSnapshot();
    expect(state.getLesson()).toBeNull();
    expect(state.setLesson(null)).toBe(false);

    state.setLesson({
      pairs: [
        {
          id: '1',
          imgData: 'img1',
          vocab: 'Apple',
          pictureDescription: 'Red apple',
        },
      ],
    });
    expect(state.getPairs()[0].pictureDescription).toBe('Red apple');

    state.replacePairs([
      {
        id: '2',
        imgData: 'img2',
        vocab: 'Banana',
        pictureDescription: 'Yellow banana',
      },
    ]);
    expect(state.getPairs()[0].pictureDescription).toBe('Yellow banana');

    state.updatePairs((pts) => {
      pts[0].vocab = 'Green Banana';
      return pts;
    });
    expect(state.getPairs()[0].pictureDescription).toBe('Yellow banana');

    state.restoreSnapshot(initialSnap);
    expect(state.getLesson()).toBeNull();
    expect(state.getPairs()).toEqual([]);
    expect(state.getLessonWords()).toEqual([]);
  });

  it('UT-TX-02: rolls back lessonState and storage keys atomically when storage write or UI render fails', () => {
    const staged = validateAndMigrateLesson({
      app: 'VocabSuite',
      pairs: [{ id: 'new1', imgData: PNG_DATA_URL, vocab: 'Imported' }],
      scrambleExtraWords: ['extra1'],
      scrambleDifficulty: 'hard',
    });

    // Subcase A: initial empty state + writeJson returns false
    const emptyState = createLessonState();
    const emptyStorage = createMemoryStorage();
    emptyStorage.writeJson = () => false;

    expect(() =>
      commitLessonImport({
        stagedLesson: staged,
        lessonState: emptyState,
        storageService: emptyStorage,
        storageKeys: STORAGE_KEYS,
      }),
    ).toThrow(/Failed to save Scramble extra words/i);
    expect(emptyState.getLesson()).toBeNull();
    expect(emptyState.getPairs()).toEqual([]);
    expect(emptyStorage.dump()).toEqual({});

    // Subcase B: pre-populated state + writeJson succeeds + writeString returns false
    const populatedState = createLessonState();
    populatedState.setLesson({
      pairs: [{ id: 'old1', imgData: PNG_DATA_URL, vocab: 'Existing' }],
    });
    const partialStorage = createMemoryStorage({
      [STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS]: JSON.stringify(['old']),
      [STORAGE_KEYS.SCRAMBLE_DIFFICULTY]: 'easy',
    });
    const origWriteString = partialStorage.writeString.bind(partialStorage);
    let failDifficulty = true;
    partialStorage.writeString = (k, v) => {
      if (failDifficulty && k === STORAGE_KEYS.SCRAMBLE_DIFFICULTY) return false;
      return origWriteString(k, v);
    };

    expect(() =>
      commitLessonImport({
        stagedLesson: staged,
        lessonState: populatedState,
        storageService: partialStorage,
        storageKeys: STORAGE_KEYS,
      }),
    ).toThrow(/Failed to save Scramble difficulty/i);
    expect(populatedState.getPairs().map((p) => p.vocab)).toEqual(['Existing']);
    expect(partialStorage.readString(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS)).toBe(
      JSON.stringify(['old']),
    );
    expect(partialStorage.readString(STORAGE_KEYS.SCRAMBLE_DIFFICULTY)).toBe('easy');

    // Subcase C: storage succeeds, lessonState committed, renderPairs throws -> full rollback + subscriber notified
    failDifficulty = false;
    const sub = vi.fn();
    populatedState.subscribe(sub);
    expect(() =>
      commitLessonImport({
        stagedLesson: staged,
        lessonState: populatedState,
        storageService: partialStorage,
        storageKeys: STORAGE_KEYS,
        renderPairs: () => {
          throw new Error('DOM render failed');
        },
      }),
    ).toThrow(/DOM render failed/);
    expect(populatedState.getPairs().map((p) => p.vocab)).toEqual(['Existing']);
    expect(partialStorage.readString(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS)).toBe(
      JSON.stringify(['old']),
    );
    expect(partialStorage.readString(STORAGE_KEYS.SCRAMBLE_DIFFICULTY)).toBe('easy');
    expect(sub).toHaveBeenCalledTimes(2);
  });
});
