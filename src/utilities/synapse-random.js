import { shuffle } from './shuffle.js';
import { synRoundSizes } from './synapse-rounds.js';

/**
 * synShuffle
 * Wrapper around shuffle for Synapse.
 */
export const synShuffle = (list, rng = Math.random) => shuffle(list, rng);

/**
 * synRounds
 * Creates rounds from a list for Synapse.
 */
export function synRounds(source, rng = Math.random) {
  const copy = synShuffle(source, rng),
    out = [];
  let offset = 0;
  synRoundSizes(copy.length).forEach((size) => {
    out.push(copy.slice(offset, offset + size));
    offset += size;
  });
  return out;
}
