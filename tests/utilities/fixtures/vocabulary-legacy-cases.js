export const uniqueWordsCases = [
  {
    name: 'empty array',
    input: [],
    expected: [],
  },
  {
    name: 'one value',
    input: ['apple'],
    expected: ['apple'],
  },
  {
    name: 'repeated values',
    input: ['apple', 'apple'],
    expected: ['apple'],
  },
  {
    name: 'case-only duplicates',
    input: ['Apple', 'apple', 'APPLE'],
    expected: ['Apple'], // first-occurrence ordering and preservation of original casing
  },
  {
    name: 'leading whitespace',
    input: [' apple', 'apple'],
    expected: ['apple'],
  },
  {
    name: 'trailing whitespace',
    input: ['apple ', 'apple'],
    expected: ['apple'],
  },
  {
    name: 'internal whitespace',
    input: ['ap ple', 'ap ple', 'ap  ple'],
    expected: ['ap ple', 'ap  ple'],
  },
  {
    name: 'empty strings',
    input: ['', ''],
    expected: [],
  },
  {
    name: 'whitespace-only strings',
    input: [' ', '  '],
    expected: [],
  },
  {
    name: 'null',
    input: [null, null],
    expected: [], // String(null || '').trim() -> '' -> filtered by Boolean
  },
  {
    name: 'undefined',
    input: [undefined, undefined],
    expected: [],
  },
  {
    name: 'false',
    input: [false, false],
    expected: [],
  },
  {
    name: 'zero',
    input: [0, 0],
    expected: [],
  },
  {
    name: 'numeric values',
    input: [123, 123.4, 123],
    expected: ['123', '123.4'],
  },
  {
    name: 'objects',
    input: [{}, { a: 1 }],
    expected: ['[object Object]'], // String({} || '') -> '[object Object]'
  },
  {
    name: 'Unicode',
    input: ['привет', 'Привет', 'ПРИВЕТ'],
    expected: ['привет'],
  },
  {
    name: 'locale-sensitive letters',
    input: ['İSTANBUL', 'istanbul', 'İstanbul'],
    expected: ['İSTANBUL', 'istanbul'],
  },
];
