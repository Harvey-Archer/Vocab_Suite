import { describe, it, expect } from 'vitest';
import { STORAGE_KEYS } from '../../src/config/storage-keys.js';

describe('Storage Keys Configuration', () => {
  it('starboard_v1 remains exact', () => {
    expect(STORAGE_KEYS.TEAMS).toBe('starboard_v1');
  });

  it('teams_focus_mode_v1 is defined for smartboard focus mode', () => {
    expect(STORAGE_KEYS.TEAMS_FOCUS_MODE).toBe('teams_focus_mode_v1');
  });

  it('teams_last_starred_v1 is defined for last-starred team indicator', () => {
    expect(STORAGE_KEYS.TEAMS_LAST_STARRED).toBe('teams_last_starred_v1');
  });

  it('teams_timer_link_v1 is defined for i-Teacher Timer live link', () => {
    expect(STORAGE_KEYS.TIMER_LINK_ENABLED).toBe('teams_timer_link_v1');
  });

  it('scramble_extra_words_v3 remains exact', () => {
    expect(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS).toBe('scramble_extra_words_v3');
  });

  it('scramble_diff_v2 remains exact', () => {
    expect(STORAGE_KEYS.SCRAMBLE_DIFFICULTY).toBe('scramble_diff_v2');
  });

  it('keys are unique', () => {
    const keys = Object.values(STORAGE_KEYS);
    const uniqueKeys = new Set(keys);
    expect(keys.length).toBe(uniqueKeys.size);
  });

  it('keys are immutable', () => {
    expect(Object.isFrozen(STORAGE_KEYS)).toBe(true);
  });
});
