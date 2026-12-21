export function uniqueWords(list) {
  const seen = new Set(),
    out = [];
  list
    .map((w) => String(w || '').trim())
    .filter(Boolean)
    .forEach((w) => {
      const k = w.toLocaleLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(w);
      }
    });
  return out;
}
