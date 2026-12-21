import { describe, it, expect } from 'vitest';
import { swapLettersCases } from './fixtures/swap-letters-legacy-cases.js';
import { swapLetters } from '../../src/utilities/scramble.js';

describe('swapLetters', () => {
  it('does not mutate the input array', () => {
    const letters = ['a', 'b', 'c'];
    const indices = [0, 1, 2];
    const lettersCopy = [...letters];
    const indicesCopy = [...indices];

    const result = swapLetters(letters, indices, 0, 2);
    expect(result).toBe('cba');
    expect(letters).toEqual(lettersCopy);
    expect(indices).toEqual(indicesCopy);
  });

  swapLettersCases.forEach(({ name, letters, indices, a, b, expected }) => {
    it(`handles ${name}`, () => {
      const lettersCopy = [...letters];
      const indicesCopy = [...indices];
      const result = swapLetters(letters, indices, a, b);
      expect(result).toBe(expected);
      expect(letters).toEqual(lettersCopy);
      expect(indices).toEqual(indicesCopy);
    });
  });
});
