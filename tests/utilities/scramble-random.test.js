import { describe, it, expect, vi } from 'vitest';
import { scrambleToken, scramblePhrase, ensureScrambled } from '../../src/utilities/scramble.js';
import { scrambleRandomFixtures } from './fixtures/scramble-random-legacy-cases.js';
import { createSequenceRng } from './helpers/random-sequence.js';

describe('scrambleToken', () => {
  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];
    for (const c of scrambleRandomFixtures.scrambleToken) {
      const rng = createSequenceRng(mockValues);
      const result = scrambleToken(c.input[0], c.input[1], rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty string', () => {
      expect(scrambleToken('', 'easy', () => 0.5)).toBe('');
    });
    it('handles one-character token', () => {
      expect(scrambleToken('a', 'easy', () => 0.5)).toBe('a');
    });
    it('handles two-character token', () => {
      expect(scrambleToken('ab', 'easy', () => 0.5)).toBe('ba');
    });
    it('handles three-character token', () => {
      expect(scrambleToken('abc', 'easy', () => 0.5)).toBe('acb');
    });
    it('handles longer token', () => {
      expect(scrambleToken('abcd', 'easy', createSequenceRng([0.9, 0.1]))).toBe('acbd');
    });
    it('handles punctuation', () => {
      expect(scrambleToken('!!!', 'easy', () => 0.5)).toBe('!!!');
    });
    it('handles leading punctuation', () => {
      expect(scrambleToken('!ab', 'easy', () => 0.5)).toBe('!ba');
    });
    it('handles trailing punctuation', () => {
      expect(scrambleToken('ab!', 'easy', () => 0.5)).toBe('ba!');
    });
    it('handles apostrophes', () => {
      expect(scrambleToken("don't", 'easy', createSequenceRng([0.99, 0.1]))).toBe("dno't");
    });
    it('handles hyphens', () => {
      expect(scrambleToken('co-op', 'easy', createSequenceRng([0.99, 0.1]))).toBe('co-op');
    });
    it('handles digits', () => {
      expect(scrambleToken('123', 'easy', () => 0.5)).toBe('123');
    });
    it('handles accented letters and non-Latin text (ignored by A-Za-z regex)', () => {
      expect(scrambleToken('résumé', 'easy', () => 0.5)).toBe('résumé');
      expect(scrambleToken('こんにちは', 'easy', () => 0.5)).toBe('こんにちは');
    });
    it('handles emoji or surrogate pairs', () => {
      expect(scrambleToken('😊😊', 'easy', () => 0.5)).toBe('😊😊');
    });
    it('handles easy, recognized non-easy difficulties, and unknown difficulty', () => {
      const token = 'abcd';
      // easy: leaves first and last char alone. 2 chars in middle -> 1 call
      const rng1 = createSequenceRng([0.1]);
      expect(scrambleToken(token, 'easy', rng1)).not.toBe(token);
      expect(rng1).toHaveBeenCalledTimes(1);
      // medium: leaves first char alone. 3 chars rest -> 2 calls
      const rng2 = createSequenceRng([0.1]);
      expect(scrambleToken(token, 'medium', rng2)).not.toBe(token);
      expect(rng2).toHaveBeenCalledTimes(2);
      // unknown (treats like hard): scrambles all 4 chars -> 3 calls
      const rng3 = createSequenceRng([0.1]);
      expect(scrambleToken(token, 'unknown', rng3)).not.toBe(token);
      expect(rng3).toHaveBeenCalledTimes(3);
    });
    it('handles nullish and object inputs (throws)', () => {
      expect(() => scrambleToken(null, 'easy')).toThrow();
      expect(() => scrambleToken(undefined, 'easy')).toThrow();
      expect(() => scrambleToken(123, 'easy')).toThrow(); // no split
      expect(() => scrambleToken({}, 'easy')).toThrow(); // no split
    });
    it('handles unchanged first shuffle (retry path) and retry limit', () => {
      const token = 'aba';
      // 'aba' middle is 'b'. easy difficulty -> middle is just 'b'. It will always be 'b'.
      // shuffleArray on ['b'] will return ['b']. It should retry up to 10 times.
      // 1 initial + 10 retries = 11 calls to shuffleArray. Since len=1, 0 RNG calls per shuffleArray.
      const rng = createSequenceRng([0.5]);
      expect(scrambleToken(token, 'easy', rng)).toBe('aab');
      expect(rng).toHaveBeenCalledTimes(0);

      // Let's force a retry with a 3-char middle (4-char word) in medium
      const rng2 = vi.fn();
      let callCount = 0;
      rng2.mockImplementation(() => {
        callCount++;
        if (callCount <= 22) return 0.99; // 1 initial + 10 retries = 11 shuffles. Each shuffle of 3 items uses 2 rng calls. Total 22 calls.
        return 0.1; // break out if it goes beyond 10 retries
      });
      const res = scrambleToken('abbb', 'medium', rng2);
      expect(res).toBe('abbb'); // Exceeded retries, returns original
      expect(rng2).toHaveBeenCalledTimes(22);
    });
    it('exact random-call count by branch', () => {
      // already covered in easy/medium/unknown and retry tests
    });
  });
});

describe('scramblePhrase', () => {
  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];
    for (const c of scrambleRandomFixtures.scramblePhrase) {
      const rng = createSequenceRng(mockValues);
      const result = scramblePhrase(c.input[0], c.input[1], rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('handles empty phrase', () => {
      expect(scramblePhrase('', 'easy', () => 0.5)).toBe('');
    });
    it('handles one word', () => {
      expect(scramblePhrase('abcd', 'easy', createSequenceRng([0.1]))).toBe('acbd');
    });
    it('handles multiple words', () => {
      expect(scramblePhrase('ab cd', 'easy', () => 0.5)).toBe('ba dc');
    });
    it('handles repeated, leading, trailing spaces, tabs, newlines', () => {
      // Note: original uses .split(' ') so spaces are preserved exactly, but tabs/newlines aren't split properly unless they match.
      // We do not normalize whitespace.
      const input = ' ab  cd\tef ';
      const rng = createSequenceRng([0.1]);
      const res = scramblePhrase(input, 'easy', rng);
      expect(res).toBe(' ba  ce\tdf ');
    });
    it('handles punctuation-only tokens', () => {
      expect(scramblePhrase('!!! ... ???', 'easy', () => 0.5)).toBe('!!! ... ???');
    });
    it('handles Unicode', () => {
      expect(scramblePhrase('こん にち は', 'easy', () => 0.5)).toBe('こん にち は');
    });
    it('handles nullish values (throws)', () => {
      expect(() => scramblePhrase(null, 'easy')).toThrow();
      expect(() => scramblePhrase(undefined, 'easy')).toThrow();
    });
    it('exact split and join behavior', () => {
      expect(scramblePhrase(' a  b ', 'easy', () => 0.5)).toBe(' a  b ');
    });
  });
});

describe('ensureScrambled', () => {
  it('matches legacy random calls and output exactly', () => {
    const mockValues = [0.12, 0.45, 0.78, 0.99, 0.33, 0.67, 0.01];
    for (const c of scrambleRandomFixtures.ensureScrambled) {
      const rng = createSequenceRng(mockValues);
      const result = ensureScrambled(c.input[0], c.input[1], rng);
      expect(result).toEqual(c.output);
      expect(rng).toHaveBeenCalledTimes(c.calls);
    }
  });

  describe('edge cases', () => {
    it('initial output differs', () => {
      const rng = createSequenceRng([0.1]);
      const res = ensureScrambled('abcd', 'easy', rng);
      expect(res).toBe('acbd');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it('initial output equals the source and fallback branch triggers', () => {
      // force scramblePhrase to fail to change it (e.g. word with duplicate inner letters like "abba")
      // "abba" in easy -> middle is "bb" -> shuffles to "bb" -> retries 10 times -> returns "abba"
      // then ensureScrambled fallback logic kicks in since length > 2
      // fallback finds longest word "abba", finds positions of letters: [0, 1, 2, 3]
      // swaps pos[4/2 - 1] and pos[4/2] -> pos[1] and pos[2] -> 'b' and 'b' (still 'abba')
      // Let's use "abca" to see a change. middle is "bc", shuffle with 0.9 will keep it "bc"?
      // wait, "abca" middle is "bc". shuffle "bc" -> if rng is 0.9, j=1. swap 1 and 1 -> "bc". retry 10 times -> "abca".
      // Then fallback: pos is [0, 1, 2, 3]. swaps pos[1] and pos[2] ('b' and 'c') -> "acba".
      const rng = vi.fn();
      let calls = 0;
      rng.mockImplementation(() => {
        calls++;
        if (calls <= 11) return 0.99; // force same shuffle for "bc" (1 initial + 10 retries = 11 calls)
        return 0.5;
      });
      const res = ensureScrambled('abca', 'easy', rng);
      expect(res).toBe('acba');
      expect(rng).toHaveBeenCalledTimes(11);
    });

    it('two or fewer ASCII letters', () => {
      expect(ensureScrambled('a', 'easy', () => 0.5)).toBe('a');
      expect(ensureScrambled('ab', 'easy', () => 0.5)).toBe('ba'); // changed by scramblePhrase
      // 'aba' has 3 ascii letters, so it falls into fallback.
      // 'ab 1' has 2 ascii letters.
      expect(ensureScrambled('ab 1', 'easy', () => 0.5)).toBe('ba 1');
    });

    it('punctuation-heavy input', () => {
      expect(ensureScrambled('!!!a!!!', 'easy', () => 0.5)).toBe('!!!a!!!');
    });

    it('non-ASCII words', () => {
      // regex uses [A-Za-z], so non-ASCII is ignored by fallback
      expect(ensureScrambled('こんにちは', 'easy', () => 0.5)).toBe('こんにちは');
    });

    it('repeated letters and impossible-to-change tokens', () => {
      const rng = vi.fn(() => 0.99);
      // "aba" -> fallback swaps pos 0 and 1 -> 'b' and 'a' -> 'baa'
      // Wait, scramblePhrase on 'aba' in easy (n=3) returns 'aab'.
      // 'aab' is different from 'aba', so ensureScrambled returns 'aab'.
      expect(ensureScrambled('aba', 'easy', rng)).toBe('aab');
    });

    it('malformed input (throws)', () => {
      expect(() => ensureScrambled(null, 'easy')).toThrow();
      expect(() => ensureScrambled(undefined, 'easy')).toThrow();
    });

    it('exact random-call count for normal and fallback paths', () => {
      // Covered above in "initial output equals the source..."
    });
  });
});
