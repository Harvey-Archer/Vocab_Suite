import { describe, it, expect } from 'vitest';

describe('Vitest harness', () => {
  it('executes a basic assertion', () => {
    expect(1 + 1).toBe(2);
  });

  it('proves the test runner is operational', () => {
    expect(typeof describe).toBe('function');
    expect(typeof it).toBe('function');
    expect(typeof expect).toBe('function');
  });
});
