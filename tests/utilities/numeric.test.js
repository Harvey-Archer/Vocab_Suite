import { describe, it, expect } from 'vitest';
import { clampCases } from './fixtures/numeric-legacy-cases';

// We will import clamp from the utility once extracted.
import { clamp } from '../../src/utilities/numeric';

describe('Numeric Utilities - clamp', () => {
  it('preserves exact legacy boundary and normal behavior', () => {
    clampCases.forEach(([v, a, b, expected]) => {
      const result = clamp(v, a, b);
      if (Number.isNaN(expected)) {
        expect(result).toBeNaN();
      } else {
        expect(result).toBe(expected);
      }
    });
  });
});
