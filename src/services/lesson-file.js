/* global Blob, URL, FileReader */
/**
 * Lesson File Service
 * Isolates File/Blob API usage, versioned lesson schema migration/validation,
 * and transactional import commit/rollback coordination.
 */
import { VERSION } from '../config/version.js';
import { DEFAULTS } from '../config/defaults.js';

export const LESSON_SCHEMA_VERSION = 1;
export const SUPPORTED_SCRAMBLE_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/[a-zA-Z0-9.+_-]+(?:;[a-zA-Z0-9.=_-]+)*,[^\s"'<>]+$/i;

export function validateAndMigrateLesson(rawData) {
  if (rawData === null || typeof rawData !== 'object' || Array.isArray(rawData)) {
    throw new Error('Invalid lesson file: root value must be a JSON object.');
  }

  if (rawData.app !== VERSION.APP_MARKER) {
    throw new Error('Invalid file format. Please upload a valid Vocab Suite .json file.');
  }

  const isLegacy = rawData.schemaVersion === undefined;
  if (!isLegacy) {
    if (typeof rawData.schemaVersion !== 'number' || !Number.isInteger(rawData.schemaVersion)) {
      throw new Error('Invalid schemaVersion: expected an integer.');
    }
    if (rawData.schemaVersion !== LESSON_SCHEMA_VERSION) {
      throw new Error(
        `Unsupported lesson schemaVersion: ${rawData.schemaVersion}. Supported version: ${LESSON_SCHEMA_VERSION}.`,
      );
    }
  }

  if (!Array.isArray(rawData.pairs)) {
    throw new Error('Invalid file format: pairs must be an array.');
  }
  if (rawData.pairs.length === 0) {
    throw new Error('No valid vocabulary pairs found in file.');
  }

  const reservedIds = new Set();
  for (const rawPair of rawData.pairs) {
    if (rawPair && typeof rawPair === 'object' && typeof rawPair.id === 'string') {
      const trimmedId = rawPair.id.trim();
      if (trimmedId.length > 0) reservedIds.add(rawPair.id);
    }
  }

  const seenIds = new Set();
  let deduplicatedIds = 0;
  const migratedPairs = [];

  for (let i = 0; i < rawData.pairs.length; i++) {
    const rawPair = rawData.pairs[i];
    if (rawPair === null || typeof rawPair !== 'object' || Array.isArray(rawPair)) {
      throw new Error(`Invalid pair at index ${i}: expected an object.`);
    }

    if (typeof rawPair.id !== 'string' || rawPair.id.trim().length === 0) {
      throw new Error(`Invalid pair at index ${i}: id must be a non-empty string.`);
    }

    let pairId = rawPair.id;
    if (seenIds.has(pairId)) {
      if (!isLegacy) {
        throw new Error(`Duplicate pair id "${rawPair.id}" at index ${i}.`);
      }
      let suffix = 2;
      let candidate = `${rawPair.id}_dup_${suffix}`;
      while (seenIds.has(candidate) || reservedIds.has(candidate)) {
        suffix += 1;
        candidate = `${rawPair.id}_dup_${suffix}`;
      }
      pairId = candidate;
      deduplicatedIds += 1;
    }
    seenIds.add(pairId);
    reservedIds.add(pairId);

    if (typeof rawPair.imgData !== 'string') {
      throw new Error(`Invalid pair at index ${i}: imgData must be a safe image data URL.`);
    }
    const trimmedImgData = rawPair.imgData.trim();
    if (!SAFE_IMAGE_DATA_URL_REGEX.test(trimmedImgData)) {
      throw new Error(`Invalid pair at index ${i}: imgData must be a safe image data URL.`);
    }

    if (typeof rawPair.vocab !== 'string') {
      throw new Error(`Invalid pair at index ${i}: vocab must be a string.`);
    }

    const stagedPair = {
      id: pairId,
      imgData: trimmedImgData,
      vocab: rawPair.vocab,
    };

    if (rawPair.pictureDescription !== undefined) {
      if (typeof rawPair.pictureDescription !== 'string') {
        throw new Error(`Invalid pair at index ${i}: pictureDescription must be a string.`);
      }
      stagedPair.pictureDescription = rawPair.pictureDescription;
    }

    migratedPairs.push(stagedPair);
  }

  let stagedExtraWords;
  const hasScrambleExtraWords = rawData.scrambleExtraWords !== undefined;
  if (hasScrambleExtraWords) {
    if (
      !Array.isArray(rawData.scrambleExtraWords) ||
      !rawData.scrambleExtraWords.every((w) => typeof w === 'string')
    ) {
      throw new Error('Invalid scrambleExtraWords: must be an array of strings.');
    }
    stagedExtraWords = [...rawData.scrambleExtraWords];
  }

  let stagedDifficulty;
  const hasScrambleDifficulty = rawData.scrambleDifficulty !== undefined;
  if (hasScrambleDifficulty) {
    if (
      typeof rawData.scrambleDifficulty !== 'string' ||
      !SUPPORTED_SCRAMBLE_DIFFICULTIES.includes(rawData.scrambleDifficulty)
    ) {
      throw new Error("Invalid scrambleDifficulty: must be 'easy', 'medium', or 'hard'.");
    }
    stagedDifficulty = rawData.scrambleDifficulty;
  }

  const migrated = {
    app: VERSION.APP_MARKER,
    schemaVersion: LESSON_SCHEMA_VERSION,
    version: typeof rawData.version === 'string' ? rawData.version : VERSION.LEGACY_COMPAT_VERSION,
    exportDate: typeof rawData.exportDate === 'string' ? rawData.exportDate : null,
    pairs: migratedPairs,
    meta: {
      migratedFromLegacy: isLegacy,
      deduplicatedIds,
    },
  };

  if (hasScrambleExtraWords) {
    migrated.scrambleExtraWords = stagedExtraWords;
  }
  if (hasScrambleDifficulty) {
    migrated.scrambleDifficulty = stagedDifficulty;
  }

  return migrated;
}

export function buildLessonExportPayload({
  pairs,
  version,
  scrambleExtraWords,
  scrambleDifficulty,
  exportDate,
} = {}) {
  const safePairs = Array.isArray(pairs)
    ? pairs.map((p) => {
        const out = {
          id: p.id,
          imgData: p.imgData,
          vocab: typeof p.vocab === 'string' ? p.vocab : String(p.vocab ?? ''),
        };
        if (typeof p.pictureDescription === 'string') {
          out.pictureDescription = p.pictureDescription;
        }
        return out;
      })
    : [];

  const safeExtraWords = Array.isArray(scrambleExtraWords)
    ? scrambleExtraWords.filter((w) => typeof w === 'string')
    : [];

  const safeDifficulty =
    typeof scrambleDifficulty === 'string' &&
    SUPPORTED_SCRAMBLE_DIFFICULTIES.includes(scrambleDifficulty)
      ? scrambleDifficulty
      : DEFAULTS.SCRAMBLE_DIFFICULTY;

  return {
    app: VERSION.APP_MARKER,
    schemaVersion: LESSON_SCHEMA_VERSION,
    version: typeof version === 'string' && version ? version : VERSION.LEGACY_COMPAT_VERSION,
    exportDate:
      typeof exportDate === 'string' && exportDate ? exportDate : new Date().toISOString(),
    pairs: safePairs,
    scrambleExtraWords: safeExtraWords,
    scrambleDifficulty: safeDifficulty,
  };
}

export function commitLessonImport({
  stagedLesson,
  lessonState,
  storageService,
  storageKeys,
  renderPairs,
  updateStartState,
  resetGame,
}) {
  const stateSnapshot = lessonState.createSnapshot();
  const prevExtraWordsRaw = storageService.readString(storageKeys.SCRAMBLE_EXTRA_WORDS, null);
  const prevDifficultyRaw = storageService.readString(storageKeys.SCRAMBLE_DIFFICULTY, null);

  try {
    if (stagedLesson.scrambleExtraWords !== undefined) {
      if (
        !storageService.writeJson(storageKeys.SCRAMBLE_EXTRA_WORDS, stagedLesson.scrambleExtraWords)
      ) {
        throw new Error('Failed to save Scramble extra words to local storage.');
      }
    }

    if (stagedLesson.scrambleDifficulty !== undefined) {
      if (
        !storageService.writeString(
          storageKeys.SCRAMBLE_DIFFICULTY,
          stagedLesson.scrambleDifficulty,
        )
      ) {
        throw new Error('Failed to save Scramble difficulty to local storage.');
      }
    }

    if (!lessonState.setLesson(stagedLesson)) {
      throw new Error('Failed to commit lesson state.');
    }

    if (typeof renderPairs === 'function') renderPairs();
    if (typeof updateStartState === 'function') updateStartState();
    if (typeof resetGame === 'function') resetGame();

    return stagedLesson;
  } catch (err) {
    try {
      if (prevExtraWordsRaw === null) {
        storageService.remove(storageKeys.SCRAMBLE_EXTRA_WORDS);
      } else {
        storageService.writeString(storageKeys.SCRAMBLE_EXTRA_WORDS, prevExtraWordsRaw);
      }
    } catch {
      // preserve primary error
    }

    try {
      if (prevDifficultyRaw === null) {
        storageService.remove(storageKeys.SCRAMBLE_DIFFICULTY);
      } else {
        storageService.writeString(storageKeys.SCRAMBLE_DIFFICULTY, prevDifficultyRaw);
      }
    } catch {
      // preserve primary error
    }

    lessonState.restoreSnapshot(stateSnapshot);
    throw err;
  }
}

export const LessonFileService = {
  LESSON_SCHEMA_VERSION,
  SUPPORTED_SCRAMBLE_DIFFICULTIES,
  validateAndMigrateLesson,
  buildLessonExportPayload,
  commitLessonImport,

  createJsonBlob(data) {
    return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  },

  createObjectUrl(blob) {
    return URL.createObjectURL(blob);
  },

  revokeObjectUrl(url) {
    URL.revokeObjectURL(url);
  },

  parseJson(text) {
    // Preserve existing validation where possible, let errors bubble up if callers handle them
    return JSON.parse(text);
  },

  readAsText(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = (e) => resolve(e.target.result);
      fr.onerror = () => reject(new Error('Failed to read file'));
      fr.readAsText(file);
    });
  },

  readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = (e) => resolve(e.target.result);
      fr.onerror = () => reject(new Error('Failed to read file'));
      fr.readAsDataURL(file);
    });
  },
};
