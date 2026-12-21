import { describe, it, expect, vi } from 'vitest';
import { prefixedUid, uid } from '../../src/utilities/ids.js';
import { idsRandomFixtures } from './fixtures/ids-random-legacy-cases.js';

describe('ids module', () => {
  describe('prefixedUid', () => {
    it('uses default "t"', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid(undefined, rng)).toBe('ti');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('preserves explicit "t"', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid('t', rng)).toBe('ti');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('preserves alternate prefix', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid('x', rng)).toBe('xi');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('produces only the random segment when passed empty string', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid('', rng)).toBe('i');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('preserves legacy `+` coercion for null', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid(null, rng)).toBe('nulli');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('applies the default parameter for undefined', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid(undefined, rng)).toBe('ti');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('preserves legacy coercion for 0', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid(0, rng)).toBe('0i');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('preserves legacy coercion for object', () => {
      const rng = vi.fn(() => 0.5);
      expect(prefixedUid({}, rng)).toBe('[object Object]i');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('invokes rng exactly once', () => {
      const rng = vi.fn(() => 0.5);
      prefixedUid('test', rng);
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('uses radix 36 and slice(2, 9)', () => {
      const rng = vi.fn(() => 0.123456789);
      expect(prefixedUid('', rng)).toBe('4fzzzxj'); // exact output of toString(36).slice(2, 9)
    });

    it('matches legacy random zero behavior', () => {
      const rng = vi.fn(() => 0);
      expect(prefixedUid('t', rng)).toBe('t'); // empty random segment
    });

    it('matches legacy random nearly-one behavior', () => {
      const rng = vi.fn(() => 0.999999999999999);
      expect(prefixedUid('t', rng)).toBe('tzzzzzzz');
    });

    it('matches all fixture cases', () => {
      for (const tc of idsRandomFixtures.prefixedUid.prefixBehaviors) {
        const rng = vi.fn(() => tc.random);
        expect(prefixedUid(tc.arg, rng)).toBe(tc.expected);
      }
      for (const tc of idsRandomFixtures.prefixedUid.randomSegments) {
        const rng = vi.fn(() => tc.random);
        expect(prefixedUid(tc.arg, rng)).toBe(tc.expected);
      }
    });
  });

  describe('uid', () => {
    it('invokes rng exactly once', () => {
      const rng = vi.fn(() => 0.5);
      uid(rng);
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('has no prefix', () => {
      const rng = vi.fn(() => 0.5);
      expect(uid(rng)).toBe('i');
    });

    it('uses radix 36 and slice(2, 9)', () => {
      const rng = vi.fn(() => 0.123456789);
      expect(uid(rng)).toBe('4fzzzxj');
    });

    it('matches legacy random zero behavior', () => {
      const rng = vi.fn(() => 0);
      expect(uid(rng)).toBe('');
    });

    it('matches legacy random nearly-one behavior', () => {
      const rng = vi.fn(() => 0.999999999999999);
      expect(uid(rng)).toBe('zzzzzzz');
    });

    it('throws if first argument is not a function', () => {
      expect(() => uid('ignored')).toThrowError(TypeError);
    });

    it('matches all fixture cases', () => {
      for (const tc of idsRandomFixtures.uid.randomSegments) {
        const rng = vi.fn(() => tc.random);
        expect(uid(rng)).toBe(tc.expected);
      }
    });
  });

  describe('Global dependencies', () => {
    it('does not mutate global Math.random', () => {
      const original = Math.random;
      prefixedUid('t');
      uid();
      expect(Math.random).toBe(original);
    });

    it('production defaults remain Math.random', () => {
      // By calling them without the rng param, we ensure they don't crash
      const res1 = prefixedUid('t');
      expect(typeof res1).toBe('string');
      const res2 = uid();
      expect(typeof res2).toBe('string');
    });
  });
});
