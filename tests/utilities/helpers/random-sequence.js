import { vi } from 'vitest';

export function createSequenceRng(values, failOnExhaust = false) {
  let index = 0;
  const rng = vi.fn(() => {
    if (failOnExhaust && index >= values.length) {
      throw new Error(
        `RNG sequence exhausted at call ${index + 1}. Provided values: ${values.length}`,
      );
    }
    const val = values.length > 0 ? values[index % values.length] : 0.5;
    index++;
    return val;
  });
  return rng;
}
