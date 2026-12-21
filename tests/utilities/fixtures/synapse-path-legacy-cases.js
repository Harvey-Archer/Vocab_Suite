export const synPathCases = [
  // [{x, y}, {x, y}, expectedString]
  [null, { x: 10, y: 10 }, ''],
  [{ x: 10, y: 10 }, null, ''],
  [null, null, ''],
  [{ x: 10, y: 10 }, { x: 10, y: 10 }, 'M 10 10 C 80 10, -60 14, 10 14'],
  [{ x: 10, y: 10 }, { x: 100, y: 10 }, 'M 10 10 C 80 10, 30 14, 100 14'],
  [{ x: 10, y: 10 }, { x: 10, y: 100 }, 'M 10 10 C 80 10, -60 100, 10 100'],
  [{ x: -10, y: -10 }, { x: -100, y: -100 }, 'M -10 -10 C 60 -10, -170 -100, -100 -100'],
  [{ x: 10.5, y: 10.5 }, { x: 20.5, y: 20.5 }, 'M 10.5 10.5 C 80.5 10.5, -49.5 20.5, 20.5 20.5'],
  [{ x: '10', y: '10' }, { x: '100', y: '100' }, 'M 10 10 C 1070 10, 30 100, 100 100'],
  [{ x: NaN, y: NaN }, { x: NaN, y: NaN }, 'M NaN NaN C NaN NaN, NaN NaN, NaN NaN'],
  [
    { x: Infinity, y: Infinity },
    { x: Infinity, y: Infinity },
    'M Infinity Infinity C NaN Infinity, NaN Infinity, Infinity Infinity',
  ],
];

export const synValidPointCases = [
  // [input, expected]
  [{ x: 10, y: 20 }, true],
  [{ x: 0, y: 0 }, true],
  [null, false],
  [undefined, false],
  [{}, false],
  [{ x: 10 }, false],
  [{ y: 20 }, false],
  [{ x: -10.5, y: 20.5 }, true],
  [{ x: '10', y: '20' }, false],
  [{ x: NaN, y: NaN }, false],
  [{ x: Infinity, y: 10 }, false],
  [{ x: 10, y: -Infinity }, false],
  [[], false],
];
