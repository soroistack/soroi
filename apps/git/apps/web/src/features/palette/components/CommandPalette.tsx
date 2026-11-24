import { useEffect, useMemo } from "react";
import { PaletteDialog } from "~/features/palette/components/PaletteDialog";
import { openPalette, usePalette } from "~/features/palette/store";
import { usePaletteActions } from "~/features/palette/use-palette-actions";
import { usePaletteContext } from "~/features/palette/use-palette-context";

// The ⌘K palette. ⌘K and Ctrl+K open it from anywhere.
export function CommandPalette() {
  const palette = usePalette();
  const ctx = usePaletteContext();
  const actions = usePaletteActions(ctx);
  const { repos, files, matches } = palette;
  const data = useMemo(
    () => ({ repos, files, matches }),
    [repos, files, matches],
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
