/* global Storage */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockStorage = {};
globalThis.localStorage = {
  getItem: (k) => (mockStorage[k] === undefined ? null : mockStorage[k]),
  setItem: (k, v) => {
    mockStorage[k] = v;
  },
  removeItem: (k) => {
    delete mockStorage[k];
  },
  clear: () => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  },
};
globalThis.Storage = function () {};
globalThis.Storage.prototype = globalThis.localStorage;
import { StorageService } from '../../src/services/storage.js';

describe('Storage Service Characterization', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should return default value when key does not exist', () => {
    expect(StorageService.readJson('nonexistent', [])).toEqual([]);
  });

  it('should successfully parse and return a valid JSON array', () => {
    localStorage.setItem('teams', JSON.stringify([{ id: '1', name: 'Team A' }]));
    expect(StorageService.readJson('teams', [])).toEqual([{ id: '1', name: 'Team A' }]);
  });

  it('should handle malformed JSON and return default value', () => {
    localStorage.setItem('bad_data', '{ invalid json');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(StorageService.readJson('bad_data', 'default')).toBe('default');
    expect(warnSpy).toHaveBeenCalled();
  });

  it('should correctly set complex objects as JSON string', () => {
    const success = StorageService.writeJson('test_key', { a: 1, b: [2, 3] });
    expect(success).toBe(true);
    expect(localStorage.getItem('test_key')).toBe(JSON.stringify({ a: 1, b: [2, 3] }));
  });

  it('should handle localStorage write failures (e.g. QuotaExceeded)', () => {
    const setItemMock = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const success = StorageService.writeJson('quota_key', 'data');
    expect(success).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
    setItemMock.mockRestore();
  });
});
