export const scrambleRandomFixtures = {
  scrambleToken: [
    {
      input: ['apple', 'easy'],
      output: 'aplpe',
      calls: 2,
    },
    {
      input: ['apple', 'medium'],
      output: 'aelpp',
      calls: 3,
    },
    {
      input: ['apple', 'hard'],
      output: 'elppa',
      calls: 4,
    },
    {
      input: ['cat', 'easy'],
      output: 'cta',
      calls: 0,
    },
    {
      input: ['cat', 'hard'],
      output: 'atc',
      calls: 2,
    },
    {
      input: ['a', 'easy'],
      output: 'a',
      calls: 0,
    },
    {
      input: ['it', 'easy'],
      output: 'ti',
      calls: 0,
    },
    {
      input: ['it', 'hard'],
      output: 'ti',
      calls: 1,
    },
    {
      input: ['123', 'easy'],
      output: '123',
      calls: 0,
    },
  ],
  scramblePhrase: [
    {
      input: ['the quick brown fox', 'easy'],
      output: 'teh qicuk bworn fxo',
      calls: 6,
    },
    {
      input: ['hello world', 'medium'],
      output: 'holle wlrod',
      calls: 6,
    },
    {
      input: ['hello world', 'hard'],
      output: 'olleh dlwro',
      calls: 8,
    },
  ],
  ensureScrambled: [
    {
      input: ['a b c', 'easy'],
      output: 'a b c',
      calls: 0,
    },
    {
      input: ['cat', 'easy'],
      output: 'cta',
      calls: 0,
    },
    {
      input: ['the quick brown fox', 'easy'],
      output: 'teh qicuk bworn fxo',
      calls: 6,
    },
  ],
};
