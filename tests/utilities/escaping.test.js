import { describe, it, expect } from 'vitest';
import { escapingLegacyCases } from './fixtures/escaping-legacy-cases.js';
import { escapeHtml } from '../../src/utilities/escaping.js';

describe('escapeHtml', () => {
  escapingLegacyCases.forEach(({ name, input, expected }) => {
    it(`handles ${name}`, () => {
      const result = escapeHtml(input);
      expect(result).toBe(expected);
    });
  });

  it('does not mutate object arguments', () => {
    const input = { toString: () => 'hi & there' };
    const inputCopy = { ...input };
    const result = escapeHtml(input);
    expect(result).toBe('hi &amp; there');
    expect(input.toString).toBeDefined();
    expect(input).toEqual(inputCopy); // Use the variable
  });
});
