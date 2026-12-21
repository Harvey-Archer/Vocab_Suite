import { describe, it, expect } from 'vitest';
import { DEFAULTS } from '../../src/config/defaults.js';

describe('Defaults Configuration', () => {
  it('default Scramble difficulty remains behaviorally unchanged', () => {
    expect(DEFAULTS.SCRAMBLE_DIFFICULTY).toBe('easy');
  });

  it('reward conversion behavior remains unchanged', () => {
    expect(DEFAULTS.DOLLAR_RATE).toBe(3);
  });

  it('default values cannot be accidentally mutated', () => {
    expect(Object.isFrozen(DEFAULTS)).toBe(true);
  });
});
