import type { PaletteMode } from "~/features/palette/palette";
import { useEffect, useMemo } from "react";
import { useFindShortcut } from "@soroi/ui";
import { useMatches } from "@tanstack/react-router";
import { PaletteDialog } from "~/features/palette/components/PaletteDialog";
import { openPalette, usePalette } from "~/features/palette/store";
import { usePaletteActions } from "~/features/palette/use-palette-actions";
import { usePaletteContext } from "~/features/palette/use-palette-context";

// Ctrl+F on a list page opens the palette mode that searches that list.
// Other pages, like a file or a commit, keep the browser find bar.
const findModes: Record<string, PaletteMode> = {
  "/": "commands",
  "/$ns/": "commands",
  "/$ns/$name/": "files",
  "/$ns/$name/tree/$": "files",
  "/$ns/$name/branches": "refs",
  "/$ns/$name/tags": "refs",
};

// The ⌘K palette. ⌘K and Ctrl+K open it from anywhere.
export function CommandPalette() {
  const palette = usePalette();
  const ctx = usePaletteContext();
  const actions = usePaletteActions(ctx);
  const { repos, files, matches, allApps } = palette;
  const routeId = useMatches({ select: (m) => m.at(-1)?.routeId ?? "" });
  const findMode = findModes[routeId];
  useFindShortcut(() => {
    if (findMode) openPalette(ctx, findMode);
  }, Boolean(findMode));
  const data = useMemo(
    () => ({ repos, files, matches, allApps }),
    [repos, files, matches, allApps],
  );

  // effect: the shortcut listens on window, so it works wherever the focus is.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        openPalette(ctx, "commands");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctx]);

  if (!palette.open) return null;
  return (
    <PaletteDialog
      key={`${palette.mode}:${palette.query}`}
      ctx={ctx}
      actions={actions}
      mode={palette.mode}
      initialQuery={palette.query}
      data={data}
      searching={palette.searching}
    />
  );
}
