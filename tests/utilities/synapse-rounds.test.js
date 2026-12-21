import { describe, it, expect } from 'vitest';
import { synRoundSizesCases } from './fixtures/synapse-round-legacy-cases';
import { synRoundSizes } from '../../src/utilities/synapse-rounds';

describe('Synapse Rounds Utilities', () => {
  describe('synRoundSizes', () => {
    it('preserves exact round array sizes logic', () => {
      synRoundSizesCases.forEach(([total, expected]) => {
        const result = synRoundSizes(total);
        expect(result).toEqual(expected);
      });
    });

    it('throws RangeError for unsafe inputs like NaN and Infinity (legacy behavior)', () => {
      expect(() => synRoundSizes(Infinity)).toThrow(RangeError);
      expect(() => synRoundSizes(NaN)).toThrow(RangeError);
      expect(() => synRoundSizes(undefined)).toThrow(RangeError);
    });
  });
});
