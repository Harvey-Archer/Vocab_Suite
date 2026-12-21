export const shuffleFixtures = {
  shuffleArray: [
    {
      input: [1, 2, 3, 4, 5],
      output: [5, 4, 3, 2, 1],
      calls: 4,
    },
    {
      input: ['a', 'b', 'c'],
      output: ['b', 'c', 'a'],
      calls: 2,
    },
    {
      input: [],
      output: [],
      calls: 0,
    },
    {
      input: [42],
      output: [42],
      calls: 0,
    },
  ],
  shuffle: [
    {
      input: [1, 2, 3, 4, 5],
      output: [5, 4, 3, 2, 1],
      calls: 4,
    },
    {
      input: ['a', 'b', 'c'],
      output: ['b', 'c', 'a'],
      calls: 2,
    },
    {
      input: [],
      output: [],
      calls: 0,
    },
    {
      input: [42],
      output: [42],
      calls: 0,
    },
  ],
};
