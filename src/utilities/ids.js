export const prefixedUid = (prefix = 't', rng = Math.random) =>
  prefix + rng().toString(36).slice(2, 9);
export const uid = (rng = Math.random) => rng().toString(36).slice(2, 9);
