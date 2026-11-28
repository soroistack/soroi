import type { PaletteMode } from "~/features/palette/palette";
import { openPalette } from "~/features/palette/store";
import { usePaletteContext } from "~/features/palette/use-palette-context";

// Opens the palette with what it needs to know about the current page.
export function useOpenPalette() {
  const ctx = usePaletteContext();
  return (mode: PaletteMode = "commands", query = "") =>
    openPalette(ctx, mode, query);
}
