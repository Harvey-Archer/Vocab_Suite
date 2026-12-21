export const idsRandomFixtures = {
  prefixedUid: {
    // Tests for parameter handling with a fixed random value (e.g., 0.5 -> "i")
    prefixBehaviors: [
      { name: 'omitted prefix', arg: undefined, random: 0.5, expected: 'ti' },
      { name: 'explicit "t"', arg: 't', random: 0.5, expected: 'ti' },
      { name: 'alternate string prefix', arg: 'x', random: 0.5, expected: 'xi' },
      { name: 'empty string', arg: '', random: 0.5, expected: 'i' },
      { name: 'null', arg: null, random: 0.5, expected: 'nulli' },
      { name: 'undefined', arg: undefined, random: 0.5, expected: 'ti' },
      { name: 'zero', arg: 0, random: 0.5, expected: '0i' },
      { name: 'positive number', arg: 42, random: 0.5, expected: '42i' },
      {
        name: 'object with default string conversion',
        arg: {},
        random: 0.5,
        expected: '[object Object]i',
      },
    ],
    // Tests for random segment handling with a fixed prefix ('t')
    randomSegments: [
      { name: 'random 0', arg: 't', random: 0, expected: 't' },
      { name: 'random nearly 1', arg: 't', random: 0.999999999999999, expected: 'tzzzzzzz' },
      {
        name: 'representative deterministic value (quarter)',
        arg: 't',
        random: 0.25,
        expected: 't9',
      },
      { name: 'representative deterministic value (half)', arg: 't', random: 0.5, expected: 'ti' },
      {
        name: 'representative deterministic value (typical)',
        arg: 't',
        random: 0.123456789,
        expected: 't4fzzzxj',
      },
    ],
  },
  uid: {
    // Non-prefixed tests have no arguments
    randomSegments: [
      { name: 'random 0', random: 0, expected: '' },
      { name: 'random nearly 1', random: 0.999999999999999, expected: 'zzzzzzz' },
      { name: 'representative deterministic value (quarter)', random: 0.25, expected: '9' },
      { name: 'representative deterministic value (half)', random: 0.5, expected: 'i' },
      {
        name: 'representative deterministic value (typical)',
        random: 0.123456789,
        expected: '4fzzzxj',
      },
    ],
  },
};
