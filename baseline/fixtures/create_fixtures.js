const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname);
const malformedDir = path.join(dir, 'malformed-lessons');

// Valid 1x1 red PNG (visually distinguishable, not transparent)
// This is a real 1x1 red pixel PNG encoded as base64.
const RED_1x1_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVQI12P4z8BQDwAEgAF/QualIQAAAABJRU5ErkJggg==';

// Valid 1x1 blue PNG (visually distinguishable for a second image)
const BLUE_1x1_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVQI12NgYPj/HwADBwF/oPbuWQAAAABJRU5ErkJggg==';

// Fixed timestamp for deterministic fixture generation
const FIXED_EXPORT_DATE = '2026-07-17T12:00:00.000Z';

// --- Lesson Fixtures (schema from legacy-data-contract-v2.6.6.md) ---

// 1. Minimal valid V2.6.6 lesson (1 pair)
const lessonSmall = {
  app: 'VocabSuite',
  version: '2.6.6-synapse-path-horizontal-fix',
  exportDate: FIXED_EXPORT_DATE,
  pairs: [{ id: 'a1b2c3d', imgData: RED_1x1_PNG, vocab: 'Apple' }],
  scrambleExtraWords: [],
  scrambleDifficulty: 'easy',
};
fs.writeFileSync(path.join(dir, 'lesson-v2.6.6-small.json'), JSON.stringify(lessonSmall, null, 2));

// 2. Multi-round V2.6.6 lesson (12 pairs — enough for Synapse multi-round)
const lessonMulti = {
  app: 'VocabSuite',
  version: '2.6.6-synapse-path-horizontal-fix',
  exportDate: FIXED_EXPORT_DATE,
  pairs: Array.from({ length: 12 }).map((_, i) => ({
    id: `mr${String(i + 1).padStart(5, '0')}`,
    imgData: i % 2 === 0 ? RED_1x1_PNG : BLUE_1x1_PNG,
    vocab: `Word ${i + 1}`,
  })),
  scrambleExtraWords: [],
  scrambleDifficulty: 'medium',
};
fs.writeFileSync(
  path.join(dir, 'lesson-v2.6.6-multi-round.json'),
  JSON.stringify(lessonMulti, null, 2),
);

// 3. Special characters lesson
const lessonSpecial = {
  app: 'VocabSuite',
  version: '2.6.6-synapse-path-horizontal-fix',
  exportDate: FIXED_EXPORT_DATE,
  pairs: [
    { id: 'sp1abcd', imgData: RED_1x1_PNG, vocab: '¡Hola! ¿Cómo estás?' },
    { id: 'sp2abcd', imgData: BLUE_1x1_PNG, vocab: 'こんにちは' },
  ],
  scrambleExtraWords: ['ñ', 'ç', 'ä'],
  scrambleDifficulty: 'hard',
};
fs.writeFileSync(
  path.join(dir, 'lesson-v2.6.6-special-characters.json'),
  JSON.stringify(lessonSpecial, null, 2),
);

// --- Storage Fixtures ---

// 4. Teams starboard_v1: exact localStorage shape
// Team IDs use prefix 't' per uid('t') at source line 1411
const teamsStorage = [
  { id: 'tab1234', name: 'Alpha', color: '#ffd166', stars: 5 },
  { id: 'tcd5678', name: 'Bravo', color: '#ef476f', stars: 12 },
];
fs.writeFileSync(path.join(dir, 'teams-starboard-v1.json'), JSON.stringify(teamsStorage, null, 2));

// 5. Scramble extra words: scramble_extra_words_v3
// Stored as JSON.stringify(Array<string>)
const scrambleExtraWords = ['bonus', 'challenge'];
fs.writeFileSync(
  path.join(dir, 'scramble-extra-words-v3.json'),
  JSON.stringify(scrambleExtraWords),
);

// 6. Scramble difficulty: scramble_diff_v2
// Stored as a RAW string, NOT JSON. One of: "easy", "medium", "hard".
fs.writeFileSync(path.join(dir, 'scramble-diff-v2.txt'), 'hard');

// --- Malformed Fixtures ---

// 7. Syntactically invalid JSON
fs.writeFileSync(
  path.join(malformedDir, 'invalid-json.json'),
  '{ "app": "VocabSuite", \n"pairs": [ { "vocab": "missing-quote } ] }',
);

// 8. Structurally valid JSON, wrong app field
fs.writeFileSync(
  path.join(malformedDir, 'wrong-app-field.json'),
  JSON.stringify(
    {
      app: 'UnknownApp',
      version: '1.0',
      pairs: [{ id: 'x', imgData: RED_1x1_PNG, vocab: 'test' }],
    },
    null,
    2,
  ),
);

// 9. Correct app but pairs missing imgData (import filter should reject all)
fs.writeFileSync(
  path.join(malformedDir, 'pairs-missing-imgdata.json'),
  JSON.stringify(
    {
      app: 'VocabSuite',
      version: '2.6.6',
      exportDate: FIXED_EXPORT_DATE,
      pairs: [
        { id: 'noimg1', vocab: 'NoImage' },
        { id: 'noimg2', vocab: 'AlsoNoImage' },
      ],
      scrambleExtraWords: [],
      scrambleDifficulty: 'easy',
    },
    null,
    2,
  ),
);

// 10. Correct app but pairs is not an array
fs.writeFileSync(
  path.join(malformedDir, 'pairs-not-array.json'),
  JSON.stringify(
    {
      app: 'VocabSuite',
      version: '2.6.6',
      pairs: 'not-an-array',
    },
    null,
    2,
  ),
);

console.log('All fixtures generated deterministically.');
