# Baseline Fixtures Manifest

All fixtures are derived from the source-level data contract documented in
`baseline/legacy-data-contract-v2.6.6.md`. No fixture was produced by
running the original V2.6.6 export interface. Terminology:

- **Source-derived synthetic fixture**: Generated from the contract found in
  the original source code, not from an actual export operation.
- **Authentic export**: A file actually downloaded through the original
  V2.6.6 export interface. (None exist in this baseline yet.)
- **Malformed**: Intentionally invalid data for error-handling tests.

## Lesson Fixtures

| Filename                                | Type                     | Schema                   | Characterizes              | Expected V2.6.6 Result          |
| --------------------------------------- | ------------------------ | ------------------------ | -------------------------- | ------------------------------- |
| `lesson-v2.6.6-small.json`              | Source-derived synthetic | Lesson export (1 pair)   | Minimal valid import       | Successfully loads 1 pair       |
| `lesson-v2.6.6-multi-round.json`        | Source-derived synthetic | Lesson export (12 pairs) | Multi-round Synapse/Memory | Successfully loads 12 pairs     |
| `lesson-v2.6.6-special-characters.json` | Source-derived synthetic | Lesson export (2 pairs)  | Unicode vocabulary         | Loads; characters render safely |

## Storage Fixtures

| Filename                       | Type                     | localStorage Key          | Serialization                   | Expected V2.6.6 Result       |
| ------------------------------ | ------------------------ | ------------------------- | ------------------------------- | ---------------------------- |
| `teams-starboard-v1.json`      | Source-derived synthetic | `starboard_v1`            | `JSON.stringify(Array<Team>)`   | Populates 2 teams with stars |
| `scramble-extra-words-v3.json` | Source-derived synthetic | `scramble_extra_words_v3` | `JSON.stringify(Array<string>)` | Loads 2 extra Scramble words |
| `scramble-diff-v2.txt`         | Source-derived synthetic | `scramble_diff_v2`        | Raw string (not JSON)           | Sets difficulty to `"hard"`  |

## Malformed Fixtures

| Filename                                       | Type      | Characterizes            | Expected V2.6.6 Result                          |
| ---------------------------------------------- | --------- | ------------------------ | ----------------------------------------------- |
| `malformed-lessons/invalid-json.json`          | Malformed | Syntax error in JSON     | `JSON.parse` throws; import rejected            |
| `malformed-lessons/wrong-app-field.json`       | Malformed | `app` !== `"VocabSuite"` | Import rejected (line 1877 check)               |
| `malformed-lessons/pairs-missing-imgdata.json` | Malformed | All pairs lack `imgData` | Filtered to 0 valid pairs; rejected (line 1882) |
| `malformed-lessons/pairs-not-array.json`       | Malformed | `pairs` is a string      | Rejected at `Array.isArray` check (line 1877)   |
