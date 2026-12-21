import { describe, it, expect } from 'vitest';
import { synPathCases, synValidPointCases } from './fixtures/synapse-path-legacy-cases';
import { synPath, synValidPoint } from '../../src/utilities/synapse-paths';

describe('Synapse Path Utilities', () => {
  describe('synPath', () => {
    it('preserves exact SVG path construction algorithms', () => {
      synPathCases.forEach(([a, b, expected]) => {
        const result = synPath(a, b);
        expect(result).toBe(expected);
      });
    });
  });

  describe('synValidPoint', () => {
    it('preserves strict finiteness and structure validation', () => {
      synValidPointCases.forEach(([input, expected]) => {
        const result = synValidPoint(input);
        expect(result).toBe(expected);
      });
    });
  });
});
