import { describe, it, expect } from 'vitest';
import { uniqueWordsCases } from './fixtures/vocabulary-legacy-cases.js';
import { uniqueWords } from '../../src/utilities/vocabulary.js';

describe('uniqueWords', () => {
  it('does not mutate the input array', () => {
    const input = ['a', 'b', 'a'];
    const copy = [...input];
    uniqueWords(input);
    expect(input).toEqual(copy);
  });

  uniqueWordsCases.forEach(({ name, input, expected }) => {
    it(`handles ${name}`, () => {
      // Create a shallow copy just in case, to prove non-mutation for all cases
      const originalInput = Array.isArray(input) ? [...input] : input;
      const result = uniqueWords(input);
      expect(result).toEqual(expected);
      if (Array.isArray(input)) {
        expect(input).toEqual(originalInput);
      }
    });
  });
});
