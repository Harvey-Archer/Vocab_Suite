import { describe, it, expect } from 'vitest';
import { LIMITS } from '../../src/config/limits.js';

describe('Limits Configuration', () => {
  it('extracted limit matches the existing V2.6.6 behavior', () => {
    expect(LIMITS.MATCHING_PAIRS_PER_ROUND).toBe(4);
  });

  it('defines CP12C pair and image capacity limits', () => {
    expect(LIMITS.MAX_PAIRS).toBe(50);
    expect(LIMITS.MAX_IMAGE_DIMENSION).toBe(1600);
    expect(LIMITS.MAX_ENCODED_IMAGE_BYTES).toBe(1048576);
  });

  it('limits object is immutable', () => {
    expect(Object.isFrozen(LIMITS)).toBe(true);
  });
});
