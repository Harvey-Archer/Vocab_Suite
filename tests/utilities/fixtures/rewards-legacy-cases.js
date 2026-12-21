export const DOLLAR_RATE = 3;

export const dollarsForStarsCases = [
  // [stars, expectedDollars]
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 1],
  [4, 1],
  [-5, 0],
  [3.5, 1],
  ['6', 2],
  ['', 0],
  [null, 0],
  [undefined, 0],
  [NaN, 0],
  [Infinity, Infinity],
  [{}, 0],
  [{ valueOf: () => 6 }, 2],
];

export const visualProgressStarsForCases = [
  // [stars, expectedRemainder]
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 1],
  [-5, 0],
  [3.5, 0.5],
  ['5', 2],
  ['', 0],
  [null, 0],
  [undefined, 0],
  [NaN, 0],
  [Infinity, NaN],
];
