/* global Blob */
import { describe, it, expect } from 'vitest';

import { LessonFileService } from '../../src/services/lesson-file.js';

describe('Lesson File Service Characterization', () => {
  it('should create a valid Blob from data object', () => {
    const data = { version: '1.0', teams: [] };
    const blob = LessonFileService.createJsonBlob(data);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/json');
  });

  it('should parse valid import text', () => {
    const text = '{"version":"1.0","teams":[{"name":"A"}]}';
    const parsed = LessonFileService.parseJson(text);
    expect(parsed.version).toBe('1.0');
    expect(parsed.teams[0].name).toBe('A');
  });

  it('should throw Error on invalid import text', () => {
    expect(() => {
      LessonFileService.parseJson('{ invalid json');
    }).toThrow();
  });
});
