import { DEFAULTS } from '../config/defaults.js';

export function dollarsForStars(stars) {
  return Math.max(0, Math.floor((Number(stars) || 0) / DEFAULTS.DOLLAR_RATE));
}

export function visualProgressStarsFor(stars) {
  const total = Math.max(0, Number(stars) || 0);
  if (total <= 0) return 0;
  const remainder = total % DEFAULTS.DOLLAR_RATE;
  return remainder === 0 ? DEFAULTS.DOLLAR_RATE : remainder;
}
