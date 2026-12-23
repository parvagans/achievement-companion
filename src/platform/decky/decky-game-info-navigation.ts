// Keep a few lines of context between pages. Prefer a nearby section boundary
// when it fits within the same step, even with translated or wrapped text.
export function gameInfoStep(height: number, remaining: number, headings: readonly number[]): number {
  if (remaining <= 2 || height <= 0) return 0;
  const stride = height * .78;
  if (remaining <= stride) return remaining;
  const stops = headings.filter(y => y >= stride * .6 && y <= stride);
  return stops.length ? Math.max(...stops) : stride;
}
