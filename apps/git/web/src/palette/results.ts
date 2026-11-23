import type { Page } from "../app/types";
import { fuzzyFilter, fuzzyScore } from "./fuzzy";
import { codeItems, codeSearchItem, commandItems, fileItems, lineItem, refItems, type PaletteItem } from "./items";
import type { CodeMatch, PaletteMode } from "./store";

export type PaletteData = { repos: string[] | null; files: string[] | null; matches: CodeMatch[] | null };

const groupLimit: Record<string, number> = { Files: 10, Branches: 5, Tags: 5 };

// rankGroups keeps each group together and puts the group with the best match first.
function rankGroups(items: PaletteItem[], query: string): PaletteItem[] {
  const groups = new Map<string, { best: number; items: { item: PaletteItem; score: number }[] }>();
  for (const item of items) {
    const score = fuzzyScore(item.label, query);
    if (score < 0) continue;
    const g = groups.get(item.group) ?? { best: -1, items: [] };
    g.best = Math.max(g.best, score);
    g.items.push({ item, score });
    groups.set(item.group, g);
  }
  return [...groups.entries()]
    .sort((a, b) => b[1].best - a[1].best)
    .flatMap(([name, g]) =>
      g.items
        .sort((a, b) => b.score - a.score)
        .slice(0, groupLimit[name] ?? 8)
        .map((x) => x.item),
    );
}

// paletteResults is what the list shows for the mode and the typed query.
export function paletteResults(page: Page, mode: PaletteMode, query: string, data: PaletteData): PaletteItem[] {
  if (mode === "files") return fuzzyFilter(fileItems(page, data.files), query, (i) => i.label, 50);
  if (mode === "refs") return fuzzyFilter(refItems(page), query, (i) => i.label, 50);
  if (mode === "code") return codeItems(page, data.matches);

  const line = lineItem(page, query);
  if (line) return [line];
  const commands = commandItems(page, data.repos);
  if (!query.trim()) return commands;
  const ranked = rankGroups([...commands, ...fileItems(page, data.files), ...refItems(page)], query.trim());
  const code = codeSearchItem(page, query);
  return code ? [...ranked, code] : ranked;
}
