export type LinkCandidate =
  | { kind: "page"; id: string; title: string }
  | { kind: "create"; title: string };

type Summary = { id: string; title: string };

// The choices in the [[ menu: matching pages, then "create" when no title matches exactly.
export function linkCandidates(
  pages: Summary[],
  query: string,
  currentId: string,
): LinkCandidate[] {
  const text = query.trim().toLowerCase();
  const matches = pages
    .filter((row) => row.id !== currentId)
    .filter((row) => row.title.toLowerCase().includes(text))
    .slice(0, 8)
    .map((row) => ({ kind: "page" as const, id: row.id, title: row.title }));
  const exact = matches.some((row) => row.title.toLowerCase() === text);
  return text && !exact
    ? [...matches, { kind: "create", title: query.trim() }]
    : matches;
}
