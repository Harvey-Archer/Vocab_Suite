/* global global */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { STORAGE_KEYS } from '../../src/config/storage-keys.js';

function makeElement(id = '') {
  const listeners = {};
  return {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    checked: false,
    dataset: {},
    style: {},
    classList: {
      add: vi.fn(),
      remove: vi.fn(),
      toggle: vi.fn(),
      contains: vi.fn(() => false),
    },
    setAttribute: vi.fn(),
    getAttribute: vi.fn(() => null),
    removeAttribute: vi.fn(),
    appendChild: vi.fn(),
    focus: vi.fn(),
    addEventListener: vi.fn((ev, cb) => {
      listeners[ev] = cb;
    }),
    removeEventListener: vi.fn(),
    _listeners: listeners,
  };
}

describe('UT-SCR-01: Scramble Reload Sync on Import', () => {
  let elements;
  let storageMap;

  beforeEach(() => {
    storageMap = new Map();
    elements = new Map();
    const getEl = (id) => {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    };

    const radioEasy = makeElement('diffEasy');
    radioEasy.value = 'easy';
    const radioHard = makeElement('diffHard');
    radioHard.value = 'hard';
    const radios = [radioEasy, radioHard];

    global.localStorage = {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    };

    global.document = {
      activeElement: null,
      getElementById: (id) => getEl(id),
      querySelector: (sel) => {
        if (sel.includes('value="easy"')) return radioEasy;
        if (sel.includes('value="hard"')) return radioHard;
        return makeElement(sel);
      },
      querySelectorAll: (sel) => {
        if (sel.includes('difficulty')) return radios;
        return [];
      },
      createElement: () => makeElement(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  });

  it('reloads scramble_extra_words_v3 and scramble_diff_v2 during updateVocabulary and updates difficultyHint during start', async () => {
    const { createScrambleActivity } = await import('../../src/activities/scramble.js');
    const root = makeElement('scrambleApp');
    const scramble = createScrambleActivity({ root, onExit: vi.fn() });

    const hintEl = elements.get('difficultyHint');
    const countLabel = elements.get('countLabel');
    expect(hintEl.textContent).toBe('Slightly scrambled so kids can still read');

    // Simulate transactional import committing storage before notifying subscribers
    storageMap.set(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS, JSON.stringify(['ñ', 'ç', 'ä']));
    storageMap.set(STORAGE_KEYS.SCRAMBLE_DIFFICULTY, 'hard');

    scramble.updateVocabulary(['¡Hola! ¿Cómo estás?', 'こんにちは']);
    expect(hintEl.textContent).toBe('Hard scramble: fully randomized');
    expect(countLabel.textContent).toBe('1 / 5');

    // Also verify start() refreshes difficultyHint even if storage changed beforehand
    storageMap.set(STORAGE_KEYS.SCRAMBLE_DIFFICULTY, 'medium');
    scramble.start();
    expect(hintEl.textContent).toBe('Medium scramble: first letter kept intact');
  });
});
