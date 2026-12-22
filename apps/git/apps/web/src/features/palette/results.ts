import type {
  CodeMatch,
  PaletteActions,
  PaletteContext,
  PaletteItem,
  PaletteMode,
} from "~/features/palette/palette";
import { fuzzyFilter, fuzzyScore } from "~/features/palette/fuzzy";
import {
  codeItems,
  codeSearchItem,
  commandItems,
  fileItems,
  lineItem,
  refItems,
} from "~/features/palette/items";

export interface PaletteData {
  repos: string[] | null;
  files: string[] | null;
  matches: CodeMatch[] | null;
  allApps: boolean;
}

const groupLimit: Record<string, number> = { Files: 10, Branches: 5, Tags: 5 };

// Keeps each group together and puts the group with the best match first.
function rankGroups(items: PaletteItem[], query: string): PaletteItem[] {
  const groups = new Map<
    string,
    { best: number; items: { item: PaletteItem; score: number }[] }
  >();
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

// What the list shows for the mode and the typed query.
export function paletteResults(
  ctx: PaletteContext,
  actions: PaletteActions,
  mode: PaletteMode,
  query: string,
  data: PaletteData,
): PaletteItem[] {
  if (mode === "files")
    return fuzzyFilter(
      fileItems(ctx, actions, data.files),
      query,
      (i) => i.label,
      50,
    );
  if (mode === "refs")
    return fuzzyFilter(refItems(ctx, actions), query, (i) => i.label, 50);
  if (mode === "code") return codeItems(ctx, actions, data.matches);

  const line = lineItem(ctx, query);
  if (line) return [line];
  const commands = commandItems(
    ctx,
    actions,
    data.repos,
    data.allApps || query.trim() !== "",
  );
  if (!query.trim()) return commands;
  const ranked = rankGroups(
    [
      ...commands,
      ...fileItems(ctx, actions, data.files),
      ...refItems(ctx, actions),
    ],
    query.trim(),
  );
  const code = codeSearchItem(ctx, actions, query);
  return code ? [...ranked, code] : ranked;
}
