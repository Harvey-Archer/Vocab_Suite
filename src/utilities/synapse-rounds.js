export function synRoundSizes(total) {
  if (total <= 0) return [];
  if (total <= 4) return [total];
  if (total === 5) return [3, 2];
  const rounds = Math.ceil(total / 4),
    threes = 4 * rounds - total,
    fours = rounds - threes;
  return [...Array(fours).fill(4), ...Array(threes).fill(3)];
}
