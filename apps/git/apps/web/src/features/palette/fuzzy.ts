// Returns -1 when the query is not a subsequence of the text. Higher is better.
// Matches in a row, at the start of a path segment and in the file name score higher.
export function fuzzyScore(text: string, query: string): number {
  if (!query) return 0;
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  const nameStart = t.lastIndexOf("/") + 1;
  let score = 0;
  let ti = 0;
  let streak = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    streak = found === ti ? streak + 1 : 0;
    score += 1 + streak * 2;
    if (found === 0 || "/-_. ".includes(t.charAt(found - 1))) score += 3;
    if (found >= nameStart) score += 1;
    ti = found + 1;
  }
  return score - t.length * 0.01;
}

export function fuzzyFilter<T>(
  items: T[],
  query: string,
  text: (item: T) => string,
  limit = 50,
): T[] {
  if (!query) return items.slice(0, limit);
  return items
    .map((item) => ({ item, score: fuzzyScore(text(item), query) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
