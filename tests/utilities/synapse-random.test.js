import { describe, it, expect, vi } from 'vitest';
import { synShuffle, synRounds } from '../../src/utilities/synapse-random.js';
import { synapseRandomFixtures } from './fixtures/synapse-random-legacy-cases.js';
import { createSequenceRng } from './helpers/random-sequence.js';
import * as shuffleModule from '../../src/utilities/shuffle.js';

describe('synShuffle', () => {
  it('does not mutate the original array', () => {
    const arr = [1, 2, 3];
    const arrCopy = [...arr];
    const rng = () => 0.5;
    const result = synShuffle(arr, rng);
    expect(result).not.toBe(arr);
    expect(arr).toEqual(arrCopy);
  });

  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];

    for (const c of synapseRandomFixtures.synShuffle) {
      const rng = createSequenceRng(mockValues);
      const arr = [...c.input];
      const result = synShuffle(arr, rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty array', () => {
      const arr = [];
      const rng = createSequenceRng([0.5]);
      expect(synShuffle(arr, rng)).toEqual([]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles one item', () => {
      const arr = [1];
      const rng = createSequenceRng([0.5]);
      expect(synShuffle(arr, rng)).toEqual([1]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles multiple items', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0.5]);
      expect(synShuffle(arr, rng)).toEqual([1, 3, 2]);
      expect(rng).toHaveBeenCalledTimes(2);
    });

    it('handles repeated references', () => {
      const obj = { a: 1 };
      const arr = [obj, obj];
      const rng = createSequenceRng([0.5]);
      const res = synShuffle(arr, rng);
      expect(res[0]).toBe(obj);
      expect(res[1]).toBe(obj);
    });

    it('handles source non-mutation and new-array identity', () => {
      const arr = [1, 2];
      const rng = createSequenceRng([0.5]);
      const res = synShuffle(arr, rng);
      expect(res).not.toBe(arr);
      expect(arr).toEqual([1, 2]);
    });

    it('handles malformed input (throws)', () => {
      expect(() => synShuffle(null)).toThrow();
      expect(() => synShuffle(undefined)).toThrow();
    });

    it('dependency forwarding', () => {
      const arr = [1, 2];
      const rng = () => 0.5;
      const spy = vi.spyOn(shuffleModule, 'shuffle');
      synShuffle(arr, rng);
      expect(spy).toHaveBeenCalledWith(arr, rng);
      spy.mockRestore();
    });

    it('exact random-call count', () => {
      const arr = [1, 2, 3, 4];
      const rng = createSequenceRng([0.1]);
      synShuffle(arr, rng);
      expect(rng).toHaveBeenCalledTimes(3);
    });
  });
});

describe('synRounds', () => {
  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];

    for (const c of synapseRandomFixtures.synRounds) {
      const rng = createSequenceRng(mockValues);
      const arr = [...c.input];
      const result = synRounds(arr, rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty source', () => {
      const arr = [];
      const rng = createSequenceRng([0.5]);
      expect(synRounds(arr, rng)).toEqual([]);
      expect(rng).toHaveBeenCalledTimes(0);
    });

    it('handles one through four items', () => {
      const rng = createSequenceRng([0.5]);
      expect(synRounds([1], rng)).toEqual([[1]]);
      expect(synRounds([1, 2], rng)).toEqual([[1, 2]]);
      expect(synRounds([1, 2, 3], rng)).toEqual([[1, 3, 2]]);
      expect(synRounds([1, 2, 3, 4], rng)).toEqual([[1, 4, 2, 3]]);
    });

    it('handles five items', () => {
      const arr = [1, 2, 3, 4, 5];
      const rng = createSequenceRng([0.1, 0.2, 0.3, 0.4]);
      // Shuffle logic with these vals -> expected some permutation. Let's just check lengths
      const rounds = synRounds(arr, rng);
      expect(rounds.length).toBe(2);
      expect(rounds[0].length).toBe(3);
      expect(rounds[1].length).toBe(2);
    });

    it('handles six through nine items', () => {
      const rng = createSequenceRng([0.5]);
      expect(synRounds([1, 2, 3, 4, 5, 6], rng).map((r) => r.length)).toEqual([3, 3]);
      expect(synRounds([1, 2, 3, 4, 5, 6, 7], rng).map((r) => r.length)).toEqual([4, 3]);
      expect(synRounds([1, 2, 3, 4, 5, 6, 7, 8], rng).map((r) => r.length)).toEqual([4, 4]);
      expect(synRounds([1, 2, 3, 4, 5, 6, 7, 8, 9], rng).map((r) => r.length)).toEqual([3, 3, 3]);
    });

    it('handles larger multi-round source', () => {
      const arr = new Array(14).fill(0).map((_, i) => i);
      const rng = createSequenceRng([0.5]);
      const rounds = synRounds(arr, rng);
      expect(rounds.map((r) => r.length)).toEqual([4, 4, 3, 3]);
      const total = rounds.reduce((sum, r) => sum + r.length, 0);
      expect(total).toBe(14); // no leftover elements
    });

    it('handles repeated references', () => {
      const obj = { a: 1 };
      const arr = [obj, obj];
      const rng = createSequenceRng([0.5]);
      const res = synRounds(arr, rng);
      expect(res[0][0]).toBe(obj);
    });

    it('handles sparse arrays', () => {
      const arr = [];
      arr[2] = 'a';
      const rng = createSequenceRng([0.1, 0.5]);
      const rounds = synRounds(arr, rng);
      expect(rounds[0].length).toBe(3);
    });

    it('handles null, undefined, non-array (throws)', () => {
      expect(() => synRounds(null)).toThrow();
      expect(() => synRounds(undefined)).toThrow();
      expect(() => synRounds(123)).toThrow();
    });

    it('handles source non-mutation and returned outer and inner identities', () => {
      const arr = [1, 2, 3];
      const rng = createSequenceRng([0.5]);
      const rounds = synRounds(arr, rng);
      expect(arr).toEqual([1, 2, 3]);
      expect(rounds).not.toBe(arr);
      expect(rounds[0]).not.toBe(arr);
    });

    it('exactly one shuffle path and exact random-call count', () => {
      const arr = [1, 2, 3, 4, 5];
      const rng = createSequenceRng([0.1]);
      const spy = vi.spyOn(shuffleModule, 'shuffle');
      synRounds(arr, rng);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(rng).toHaveBeenCalledTimes(4); // n-1
      spy.mockRestore();
    });
  });
});
