import { useMemo } from "react";
import type { Page } from "../app/types";
import { PaletteDialog } from "./PaletteDialog";
import { usePalette } from "./store";

export function CommandPalette({ page }: { page: Page }) {
  const palette = usePalette();
  const { repos, files, matches } = palette;
  const data = useMemo(() => ({ repos, files, matches }), [repos, files, matches]);
  if (!palette.open) return null;
  return (
    <PaletteDialog
      key={`${palette.mode}:${palette.query}`}
      page={page}
      mode={palette.mode}
      initialQuery={palette.query}
      data={data}
      searching={palette.searching}
    />
  );
}
