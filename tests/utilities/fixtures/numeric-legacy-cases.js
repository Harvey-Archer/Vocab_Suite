export const clampCases = [
  // [v, a, b, expected]
  [5, 0, 10, 5],
  [-5, 0, 10, 0],
  [15, 0, 10, 10],
  [0, 0, 10, 0],
  [10, 0, 10, 10],
  [5, 10, 0, 10],
  [NaN, 0, 10, NaN],
  [Infinity, 0, 10, 10],
  [-Infinity, 0, 10, 0],
  ['5', 0, 10, 5],
  [undefined, 0, 10, NaN],
  [null, 0, 10, 0],
];
