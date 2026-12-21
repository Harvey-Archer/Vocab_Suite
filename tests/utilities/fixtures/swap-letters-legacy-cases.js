export const swapLettersCases = [
  {
    name: 'normal swap',
    letters: ['a', 'b', 'c'],
    indices: [0, 1, 2],
    a: 0,
    b: 2,
    expected: 'cba',
  },
  {
    name: 'swapping the same position',
    letters: ['a', 'b', 'c'],
    indices: [0, 1, 2],
    a: 1,
    b: 1,
    expected: 'abc',
  },
  {
    name: 'empty letters array',
    letters: [],
    indices: [0, 1],
    a: 0,
    b: 1,
    expected: '',
  },
  {
    name: 'empty index array',
    letters: ['a', 'b'],
    indices: [],
    a: 0,
    b: 1,
    expected: 'ab', // indices[a] and indices[b] are undefined. letters[undefined] is undefined. out[undefined] = undefined. .join('') skips undefined. Wait! out[undefined] = undefined adds a property to array! .join('') will just output 'ab'.
  },
  {
    name: 'one-character input',
    letters: ['a'],
    indices: [0],
    a: 0,
    b: 0,
    expected: 'a',
  },
  {
    name: 'negative indices',
    letters: ['a', 'b', 'c'],
    indices: [-1, -2],
    a: 0,
    b: 1,
    expected: 'abc', // indices[-1] -> undefined. letters[undefined] -> undefined. out[undefined] = undefined. length doesn't change, join('') yields 'abc'.
  },
  {
    name: 'out-of-range indices',
    letters: ['a', 'b'],
    indices: [5, 6],
    a: 0,
    b: 1,
    expected: 'ab', // same logic, undefined properties don't affect join()
  },
  {
    name: 'duplicate indices',
    letters: ['a', 'b', 'c'],
    indices: [0, 0],
    a: 0,
    b: 1,
    expected: 'abc', // swapping identical indices yields same string
  },
  {
    name: 'fractional indices',
    letters: ['a', 'b', 'c'],
    indices: [0.5, 1.5],
    a: 0,
    b: 1,
    expected: 'abc',
  },
  {
    name: 'numeric-string indices',
    letters: ['a', 'b', 'c'],
    indices: ['0', '2'],
    a: 0,
    b: 1,
    expected: 'cba', // Arrays coerce numeric string properties to array indices.
  },
  {
    name: 'undefined positions',
    letters: ['a', 'b', 'c'],
    indices: [0, undefined],
    a: 0,
    b: 1,
    expected: 'bc', // out[0] becomes undefined. .join('') skips undefined.
  },
  {
    name: 'sparse arrays',
    // eslint-disable-next-line no-sparse-arrays
    letters: ['a', , 'c'],
    indices: [0, 2],
    a: 0,
    b: 1,
    expected: 'ca',
  },
  {
    name: 'Unicode code units',
    letters: ['п', 'р', 'и'],
    indices: [0, 2],
    a: 0,
    b: 1,
    expected: 'ирп',
  },
  {
    name: 'emoji or surrogate pairs',
    letters: ['👍', '😎'],
    indices: [0, 1],
    a: 0,
    b: 1,
    expected: '😎👍',
  },
];
