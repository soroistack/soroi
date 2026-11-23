import type { Page } from "../app/types";
import { PaletteDialog } from "./PaletteDialog";
import { usePalette } from "./store";

export function CommandPalette({ page }: { page: Page }) {
  const palette = usePalette();
  if (!palette.open) return null;
  return <PaletteDialog key={palette.mode} page={page} mode={palette.mode} repos={palette.repos} files={palette.files} />;
}
