import { shuffleArray } from './shuffle.js';

export function swapLetters(letters, indices, a, b) {
  const out = letters.slice(),
    i = indices[a],
    j = indices[b];
  out[i] = letters[j];
  out[j] = letters[i];
  return out.join('');
}

export function scrambleToken(token, difficulty, rng = Math.random) {
  const letters = token.split('');
  if (!/[A-Za-z]/.test(token)) return token;
  const idx = [],
    chars = [];
  for (let i = 0; i < letters.length; i++)
    if (/[A-Za-z]/.test(letters[i])) {
      idx.push(i);
      chars.push(letters[i]);
    }
  const n = chars.length;
  if (n <= 1) return token;
  if (difficulty === 'easy') {
    if (n === 2) return swapLetters(letters, idx, 0, 1);
    if (n === 3) return swapLetters(letters, idx, 1, 2);
    let middle = chars.slice(1, n - 1),
      sh = shuffleArray(middle.slice(), rng),
      tries = 0;
    while (sh.join('') === middle.join('') && tries < 10) {
      sh = shuffleArray(middle.slice(), rng);
      tries++;
    }
    const out = letters.slice();
    for (let k = 0; k < sh.length; k++) out[idx[1 + k]] = sh[k];
    return out.join('');
  }
  if (difficulty === 'medium') {
    if (n === 2) return swapLetters(letters, idx, 0, 1);
    let rest = chars.slice(1),
      sh = shuffleArray(rest.slice(), rng),
      tries = 0;
    while (sh.join('') === rest.join('') && tries < 10) {
      sh = shuffleArray(rest.slice(), rng);
      tries++;
    }
    const out = letters.slice();
    for (let k = 0; k < sh.length; k++) out[idx[1 + k]] = sh[k];
    return out.join('');
  }
  let sh = shuffleArray(chars.slice(), rng),
    tries = 0;
  while (sh.join('') === chars.join('') && tries < 10) {
    sh = shuffleArray(chars.slice(), rng);
    tries++;
  }
  const out = letters.slice();
  for (let k = 0; k < sh.length; k++) out[idx[k]] = sh[k];
  return out.join('');
}

export function scramblePhrase(p, d, rng = Math.random) {
  return p
    .split(' ')
    .map((x) => scrambleToken(x, d, rng))
    .join(' ');
}

export function ensureScrambled(o, d, rng = Math.random) {
  let s = scramblePhrase(o, d, rng);
  if (s === o && o.replace(/[^A-Za-z]/g, '').length > 2) {
    const tokens = o.split(' ');
    let li = 0;
    for (let i = 1; i < tokens.length; i++)
      if (tokens[i].replace(/[^A-Za-z]/g, '').length > tokens[li].replace(/[^A-Za-z]/g, '').length)
        li = i;
    const letters = tokens[li].split(''),
      pos = [];
    for (let i = 0; i < letters.length; i++) if (/[A-Za-z]/.test(letters[i])) pos.push(i);
    if (pos.length >= 2) {
      const a = pos[Math.floor(pos.length / 2) - 1],
        b = pos[Math.floor(pos.length / 2)];
      [letters[a], letters[b]] = [letters[b], letters[a]];
      tokens[li] = letters.join('');
      s = tokens.join(' ');
    }
  }
  return s;
}
