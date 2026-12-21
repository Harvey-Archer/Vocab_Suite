import { describe, it, expect } from 'vitest';
import {
  dollarsForStarsCases,
  visualProgressStarsForCases,
  DOLLAR_RATE as FIXTURE_RATE,
} from './fixtures/rewards-legacy-cases';
import { DEFAULTS } from '../../src/config/defaults';

// Ensure the application config matches the fixture expectation
if (DEFAULTS.DOLLAR_RATE !== FIXTURE_RATE) {
  throw new Error('Configured DOLLAR_RATE does not match test fixtures');
}

import { dollarsForStars, visualProgressStarsFor } from '../../src/utilities/rewards';

describe('Reward Utilities', () => {
  describe('dollarsForStars', () => {
    it('preserves exact legacy coercion and floor arithmetic', () => {
      dollarsForStarsCases.forEach(([stars, expected]) => {
        const result = dollarsForStars(stars);
        expect(result).toBe(expected);
      });
    });
  });

  describe('visualProgressStarsFor', () => {
    it('preserves exact remainder modulo arithmetic', () => {
      visualProgressStarsForCases.forEach(([stars, expected]) => {
        const result = visualProgressStarsFor(stars);
        if (Number.isNaN(expected)) {
          expect(result).toBeNaN();
        } else {
          expect(result).toBe(expected);
        }
      });
    });
  });
});
