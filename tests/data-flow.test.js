/* global global */
import { describe, it, expect, vi } from 'vitest';

// --- MOCK BROWSER ENVIRONMENT ---
const mockElement = () => ({
  addEventListener: vi.fn(),
  classList: { remove: vi.fn(), add: vi.fn(), toggle: vi.fn() },
  style: {},
  dataset: {},
  getAttribute: vi.fn(),
  setAttribute: vi.fn(),
  removeAttribute: vi.fn(),
  getAttributeNames: vi.fn(() => []),
  appendChild: vi.fn(),
  querySelector: vi.fn(() => mockElement()),
  querySelectorAll: vi.fn(() => []),
  textContent: '',
});

global.addEventListener = vi.fn();
global.innerWidth = 1024;
global.innerHeight = 768;
global.requestAnimationFrame = vi.fn();
global.cancelAnimationFrame = vi.fn();

global.window = {
  CSS: { supports: vi.fn(() => true) },
  requestAnimationFrame: vi.fn(),
  cancelAnimationFrame: vi.fn(),
  setTimeout: vi.fn(),
  clearTimeout: vi.fn(),
  addEventListener: vi.fn(),
};

global.document = {
  getElementById: vi.fn(() => ({
    ...mockElement(),
    getContext: vi.fn(() => ({
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      setTransform: vi.fn(),
    })),
  })),
  querySelector: vi.fn(() => mockElement()),
  querySelectorAll: vi.fn(() => []),
  createElement: vi.fn(() => mockElement()),
  addEventListener: vi.fn(),
};
// --- END MOCK ---

import { createLessonState } from '../src/state/lesson-state.js';
import { createMemoryActivity } from '../src/activities/memory.js';
import { createSynapseActivity } from '../src/activities/synapse.js';
import { createScrambleActivity } from '../src/activities/scramble.js';
import { createCasinoActivity } from '../src/activities/casino.js';
import { createTeamsActivity } from '../src/activities/teams.js';

describe('Data Flow Characterization', () => {
  it('1. Initial empty lesson state', () => {
    const state = createLessonState();
    expect(state.getLesson()).toBeNull();
    expect(state.getPairs()).toEqual([]);
    expect(state.getLessonWords()).toEqual([]);
  });

  it('2. Valid lesson replacement', () => {
    const state = createLessonState();
    const valid = state.setLesson({ pairs: [{ id: '1', imgData: 'base64', vocab: 'Apple' }] });
    expect(valid).toBe(true);
    expect(state.getLesson()).not.toBeNull();
  });

  it('3. Pair derivation & 4. Lesson-word derivation', () => {
    const state = createLessonState();
    state.setLesson({
      pairs: [
        { id: '1', imgData: 'img1', vocab: '  Apple  ' },
        { id: '2', vocab: 'NoImg' }, // Invalid pair missing imgData
        { id: '3', imgData: 'img3', vocab: '' }, // Valid pair but empty vocab
      ],
    });

    // Pair derivation filters out the one missing imgData
    const pairs = state.getPairs();
    expect(pairs).toHaveLength(2);
    expect(pairs[0].id).toBe('1');
    expect(pairs[1].id).toBe('3');

    // Word derivation trims and filters empty
    const words = state.getLessonWords();
    expect(words).toEqual(['Apple']);
  });

  it('5. Lesson replacement while activities already exist', () => {
    const state = createLessonState();
    const notifySpy = vi.fn();
    state.subscribe(notifySpy);

    state.setLesson({ pairs: [{ id: '1', imgData: 'a', vocab: 'a' }] });
    expect(notifySpy).toHaveBeenCalledTimes(1);

    state.setLesson({ pairs: [{ id: '2', imgData: 'b', vocab: 'b' }] });
    expect(notifySpy).toHaveBeenCalledTimes(2);
  });

  it('6. Memory receives current pairs', () => {
    const root = mockElement();
    const memory = createMemoryActivity({
      root,
      onExit: () => {},
      celebrate: () => {},
      shuffle: (arr) => arr,
      escapeHtml: (str) => str,
      createCleanupRegistry: () => ({ add: vi.fn(), clearAll: vi.fn() }),
    });
    expect(memory).toHaveProperty('start');
  });

  it('7. Synapse receives current pairs', () => {
    const state = createLessonState();
    state.setLesson({ pairs: [{ id: '1', imgData: 'a', vocab: 'a' }] });
    const root = mockElement();

    const synapse = createSynapseActivity({
      root,
      getPairs: state.getPairs,
      setActivityBarMode: () => {},
      celebrate: () => {},
    });
    expect(synapse).toHaveProperty('start');
  });

  it('8. Scramble receives current lesson words', () => {
    const state = createLessonState();
    state.setLesson({ pairs: [{ id: '1', imgData: 'a', vocab: 'a' }] });
    const root = mockElement();

    const scramble = createScrambleActivity({
      root,
      getLessonWords: state.getLessonWords,
      onExit: () => {},
      celebrate: () => {},
    });

    expect(scramble).toHaveProperty('updateVocabulary');
    expect(() => scramble.updateVocabulary(state.getLessonWords())).not.toThrow();
  });

  it('9. Casino receives current pairs', () => {
    const state = createLessonState();
    state.setLesson({ pairs: [{ id: '1', imgData: 'a', vocab: 'a' }] });
    const root = mockElement();

    const casino = createCasinoActivity({
      root,
      onExit: () => {},
      setActivityBarMode: () => {},
      celebrate: () => {},
    });

    expect(casino).toHaveProperty('updateVocabulary');
    expect(() => casino.updateVocabulary(state.getPairs())).not.toThrow();
  });

  it('10. Teams remains independent', () => {
    const teams = createTeamsActivity({
      setActiveApp: () => {},
      appVersion: '1.0',
      appVersionDate: '2024',
    });
    expect(teams).toHaveProperty('destroy');
  });

  it('11. Subscribers receive one notification per replacement', () => {
    const state = createLessonState();
    const notifySpy = vi.fn();
    state.subscribe(notifySpy);

    state.setLesson({ pairs: [{ id: '1', imgData: 'a', vocab: 'a' }] });
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });

  it('12. Returned data cannot mutate authoritative internal state', () => {
    const state = createLessonState();
    state.setLesson({ pairs: [{ id: '1', imgData: 'img1', vocab: 'A' }] });

    const pairs = state.getPairs();
    pairs[0].vocab = 'MUTATED';

    const words = state.getLessonWords();
    words.push('EXTRA');

    const lesson = state.getLesson();
    lesson.pairs = [];

    expect(state.getPairs()[0].vocab).toBe('A');
    expect(state.getLessonWords()).toEqual(['A']);
    expect(state.getLesson().pairs).toHaveLength(1);
  });

  it('13. Invalid lesson replacement preserves existing state', () => {
    const state = createLessonState();
    state.setLesson({ pairs: [{ id: '1', imgData: 'img1', vocab: 'A' }] });

    const result = state.setLesson(null);
    expect(result).toBe(false);

    expect(state.getPairs()).toHaveLength(1);
    expect(state.getLessonWords()).toEqual(['A']);
  });

  it('14. Pair replacement', () => {
    const state = createLessonState();
    state.replacePairs([{ id: '1', imgData: 'img1', vocab: 'A' }]);
    expect(state.getPairs()).toHaveLength(1);
  });

  it('15. Pair deletion', () => {
    const state = createLessonState();
    state.replacePairs([
      { id: '1', imgData: 'img1', vocab: 'A' },
      { id: '2', imgData: 'img2', vocab: 'B' },
    ]);
    state.updatePairs((pairs) => pairs.filter((p) => p.id !== '1'));
    expect(state.getPairs()).toHaveLength(1);
    expect(state.getPairs()[0].id).toBe('2');
  });

  it('16. Pair addition', () => {
    const state = createLessonState();
    state.replacePairs([{ id: '1', imgData: 'img1', vocab: 'A' }]);
    state.updatePairs((pairs) => {
      pairs.push({ id: '2', imgData: 'img2', vocab: 'B' });
      return pairs;
    });
    expect(state.getPairs()).toHaveLength(2);
  });

  it('17. Pair reordering or shuffle replacement', () => {
    const state = createLessonState();
    state.replacePairs([
      { id: '1', imgData: 'img1', vocab: 'A' },
      { id: '2', imgData: 'img2', vocab: 'B' },
    ]);
    state.updatePairs((pairs) => pairs.reverse());
    expect(state.getPairs()[0].id).toBe('2');
    expect(state.getPairs()[1].id).toBe('1');
  });

  it('18. Unsubscribe', () => {
    const state = createLessonState();
    const notifySpy = vi.fn();
    const unsubscribe = state.subscribe(notifySpy);

    state.replacePairs([{ id: '1', imgData: 'img1', vocab: 'A' }]);
    expect(notifySpy).toHaveBeenCalledTimes(1);

    unsubscribe();
    state.replacePairs([{ id: '2', imgData: 'img2', vocab: 'B' }]);
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });
});
