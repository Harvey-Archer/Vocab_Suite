export const escapingLegacyCases = [
  {
    name: 'ampersand',
    input: 'hello & world',
    expected: 'hello &amp; world',
  },
  {
    name: 'less-than',
    input: '<script>',
    expected: '&lt;script&gt;',
  },
  {
    name: 'greater-than',
    input: '<div>',
    expected: '&lt;div&gt;',
  },
  {
    name: 'double quote',
    input: 'class="test"',
    expected: 'class=&quot;test&quot;',
  },
  {
    name: 'single quote',
    input: "it's fine",
    expected: 'it&#39;s fine',
  },
  {
    name: 'null',
    input: null,
    expected: 'null',
  },
  {
    name: 'undefined',
    input: undefined,
    expected: 'undefined',
  },
  {
    name: 'numbers',
    input: 123.45,
    expected: '123.45',
  },
  {
    name: 'booleans',
    input: true,
    expected: 'true',
  },
  {
    name: 'objects',
    input: { a: 1 },
    expected: '[object Object]',
  },
  {
    name: 'Unicode',
    input: '안녕하세요',
    expected: '안녕하세요',
  },
  {
    name: 'already escaped entities',
    input: '&lt;div&gt;',
    expected: '&amp;lt;div&amp;gt;', // It double-escapes! '&' becomes '&amp;'
  },
];
