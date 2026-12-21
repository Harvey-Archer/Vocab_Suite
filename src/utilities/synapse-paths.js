export function synPath(a, b) {
  if (!a || !b) return '';
  const bend = Math.max(70, Math.abs(b.x - a.x) * 0.42);
  const y2 = Math.abs(a.y - b.y) < 4 ? b.y + 4 : b.y;
  return `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${y2}, ${b.x} ${y2}`;
}

export function synValidPoint(p) {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
}
