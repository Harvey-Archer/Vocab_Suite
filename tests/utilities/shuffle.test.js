import { describe, it, expect } from 'vitest';
import { shuffleArray, shuffle } from '../../src/utilities/shuffle.js';
import { shuffleFixtures } from './fixtures/shuffle-random-legacy-cases.js';
import { createSequenceRng } from './helpers/random-sequence.js';

describe('shuffleArray', () => {
  it('mutates the original array and returns same reference', () => {
    const arr = [1, 2, 3];
    const rng = () => 0.5;
    const result = shuffleArray(arr, rng);
    expect(result).toBe(arr); // identity assertion
  });

  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];

    for (const c of shuffleFixtures.shuffleArray) {
      const rng = createSequenceRng(mockValues);
      const arr = [...c.input];
      const result = shuffleArray(arr, rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty array', () => {
      const arr = [];
      const rng = createSequenceRng([0.5]);
      expect(shuffleArray(arr, rng)).toEqual([]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles one item', () => {
      const arr = [1];
      const rng = createSequenceRng([0.5]);
      expect(shuffleArray(arr, rng)).toEqual([1]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles two items', () => {
      const arr = [1, 2];
      const rng = createSequenceRng([0.99]); // index 1 with 0.99 * 2 = 1 (swap 1 and 1)
      expect(shuffleArray(arr, rng)).toEqual([1, 2]);
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('handles three items', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0.0, 0.5]); // i=2: 0*3=0. swap 0 and 2. -> [3, 2, 1]. i=1: 0.5*2=1. swap 1 and 1. -> [3, 2, 1]
      expect(shuffleArray(arr, rng)).toEqual([3, 2, 1]);
      expect(rng).toHaveBeenCalledTimes(2);
    });

    it('handles repeated primitive values', () => {
      const arr = [1, 1, 1];
      const rng = createSequenceRng([0.1, 0.2]);
      expect(shuffleArray(arr, rng)).toEqual([1, 1, 1]);
    });

    it('handles repeated object references', () => {
      const obj = { a: 1 };
      const arr = [obj, obj];
      const rng = createSequenceRng([0.1]);
      expect(shuffleArray(arr, rng)[0]).toBe(obj);
    });

    it('handles sparse array (holes vs explicit undefined)', () => {
      const arr = [];
      arr[2] = 'a'; // [empty, empty, 'a']
      const rng = createSequenceRng([0.1, 0.5]); // i=2, rng=0.1 -> j=0. swap 0 and 2. -> ['a', empty, empty]. i=1, rng=0.5 -> j=1. swap 1 and 1.
      const result = shuffleArray(arr, rng);
      expect(result[0]).toBe('a');
      expect(0 in result).toBe(true);
      expect(1 in result).toBe(true);
      expect(2 in result).toBe(true);
      expect(result[1]).toBeUndefined();
    });

    it('handles frozen array (should throw)', () => {
      const arr = Object.freeze([1, 2]);
      const rng = createSequenceRng([0.1]);
      expect(() => shuffleArray(arr, rng)).toThrow();
    });

    it('handles non-array with length and indexed properties', () => {
      const obj = { 0: 'a', 1: 'b', length: 2 };
      const rng = createSequenceRng([0.1]); // i=1, rng=0.1 -> j=0. swap 0 and 1.
      const result = shuffleArray(obj, rng);
      expect(result[0]).toBe('b');
      expect(result[1]).toBe('a');
      expect(result).toBe(obj);
    });

    it('handles null, undefined, and missing argument (throws)', () => {
      expect(() => shuffleArray(null)).toThrow();
      expect(() => shuffleArray(undefined)).toThrow();
      expect(() => shuffleArray()).toThrow();
    });

    it('handles random value 0', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0]);
      // i=2: j=0 -> swap(2,0) -> [3, 2, 1]
      // i=1: j=0 -> swap(1,0) -> [2, 3, 1]
      expect(shuffleArray(arr, rng)).toEqual([2, 3, 1]);
    });

    it('handles random value nearly 1', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0.999999999999999]);
      // i=2: j=2 -> swap(2,2) -> [1, 2, 3]
      // i=1: j=1 -> swap(1,1) -> [1, 2, 3]
      expect(shuffleArray(arr, rng)).toEqual([1, 2, 3]);
    });

    it('handles random value 0.5', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0.5]);
      // i=2: 0.5*3 = 1 -> swap(2,1) -> [1, 3, 2]
      // i=1: 0.5*2 = 1 -> swap(1,1) -> [1, 3, 2]
      expect(shuffleArray(arr, rng)).toEqual([1, 3, 2]);
    });

    it('handles injected sequence exactly N minus 1 calls', () => {
      const arr = [1, 2, 3, 4, 5];
      const rng = createSequenceRng([0.1, 0.2, 0.3, 0.4]);
      shuffleArray(arr, rng);
      expect(rng).toHaveBeenCalledTimes(4); // N - 1
    });
  });
});

describe('shuffle', () => {
  it('does not mutate the original array and returns new array', () => {
    const arr = [1, 2, 3];
    const arrCopy = [...arr];
    const rng = () => 0.5;
    const result = shuffle(arr, rng);
    expect(result).not.toBe(arr);
    expect(arr).toEqual(arrCopy);
  });

  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];

    for (const c of shuffleFixtures.shuffle) {
      const rng = createSequenceRng(mockValues);
      const arr = [...c.input];
      const result = shuffle(arr, rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty array', () => {
      const arr = [];
      const rng = createSequenceRng([0.5]);
      const result = shuffle(arr, rng);
      expect(result).toEqual([]);
      expect(result).not.toBe(arr);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles one item', () => {
      const arr = [1];
      const rng = createSequenceRng([0.5]);
      expect(shuffle(arr, rng)).toEqual([1]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles sparse-array behavior', () => {
      const arr = [];
      arr[2] = 'a';
      const rng = createSequenceRng([0.1, 0.5]);
      const result = shuffle(arr, rng);
      expect(result[0]).toBe('a');
      expect(0 in result).toBe(true);
      expect(1 in result).toBe(true);
      expect(2 in result).toBe(true);
    });

    it('retained item identity', () => {
      const obj = { id: 1 };
      const arr = [obj];
      const result = shuffle(arr, () => 0);
      expect(result[0]).toBe(obj);
    });

    it('handles malformed-input behavior (throws)', () => {
      expect(() => shuffle(null)).toThrow();
      expect(() => shuffle(undefined)).toThrow();
      expect(() => shuffle()).toThrow();
      expect(() => shuffle(123)).toThrow(); // numbers don't have slice
    });

    it('exact N minus 1 call count', () => {
      const arr = [1, 2, 3, 4, 5, 6];
      const rng = createSequenceRng([0.1]);
      shuffle(arr, rng);
      expect(rng).toHaveBeenCalledTimes(5);
    });
  });
});
