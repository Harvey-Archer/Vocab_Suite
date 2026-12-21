/**
 * Storage Service
 * Extracted from monolithic app to isolate browser storage APIs.
 */

export const StorageService = {
  readJson(key, defaultValue = null, storage = globalThis.localStorage) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) return defaultValue;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('Storage read error', e);
      return defaultValue;
    }
  },

  writeJson(key, value, storage = globalThis.localStorage) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('Storage write error', e);
      return false;
    }
  },

  readString(key, defaultValue = null, storage = globalThis.localStorage) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) return defaultValue;
      return raw;
    } catch (e) {
      console.warn('Storage read error', e);
      return defaultValue;
    }
  },

  writeString(key, value, storage = globalThis.localStorage) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (e) {
      console.warn('Storage write error', e);
      return false;
    }
  },

  remove(key, storage = globalThis.localStorage) {
    try {
      storage.removeItem(key);
      return true;
    } catch (e) {
      console.warn('Storage remove error', e);
      return false;
    }
  },
};
