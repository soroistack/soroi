import { z } from "zod/v4";

// The push webhook of GitHub and of Soroi Git. Other fields are ignored.
// GitHub sends the author as an object, Soroi Git as a name.
export const pushPayload = z.object({
  ref: z.string(),
  deleted: z.boolean().default(false),
  commits: z
    .array(
      z.object({
        id: z.string(),
        message: z.string(),
        url: z.string(),
        author: z.union([z.string(), z.object({ name: z.string() })]),
      }),
    )
    .default([]),
  repository: z.object({ full_name: z.string() }),
});

// "refs/heads/main" -> "main". Tags and other refs give null.
export function branchOf(ref: string) {
  return ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null;
}

// Finds issue ids like WEB-12 in commit subjects, in any case.
// Only keys of the workspace's teams count, so "utf-8" links nothing.
export function issueRefsIn(text: string, teamKeys: string[]) {
  const keys = new Set(teamKeys.map((k) => k.toUpperCase()));
  const found = new Set<string>();
  for (const m of text.matchAll(
    /(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]{0,4})-(\d{1,9})(?!\d)/g,
  )) {
    const key = (m[1] ?? "").toUpperCase();
    if (keys.has(key)) found.add(`${key}-${Number(m[2])}`);
  }
  return [...found];
}

// "feat(cart)!: add totals (WEB-12)" -> { type: "feat", summary: "add totals" }.
// A subject that is no conventional commit keeps its text and gets no type.
export function commitTitle(subject: string) {
  const match = /^([a-z]+)(?:\([^)]*\))?!?:\s*(.+)$/i.exec(subject);
  const type = match?.[1]?.toLowerCase() ?? null;
  const text = match?.[2] ?? subject;
  const summary = text
    .replace(
      /\s*\([A-Za-z][A-Za-z0-9]{0,4}-\d+(?:,\s*[A-Za-z][A-Za-z0-9]{0,4}-\d+)*\)\s*$/,
      "",
    )
    .trim();
  return { type, summary: summary || text };
}

// Main and master first, then the other branches by name.
export function sortBranches(branches: string[]) {
  const rank = (b: string) => (b === "main" || b === "master" ? 0 : 1);
  return [...new Set(branches)].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b),
  );
}
