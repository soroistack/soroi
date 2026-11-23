import type { Theme } from "../app/theme";
import { ThemePreviewHalf } from "./ThemePreviewHalf";

// ThemePreview draws a tiny page in the theme's own tokens. "system" shows both halves.
export function ThemePreview({ id }: { id: Theme }) {
  return (
    <div className="relative h-20 overflow-hidden rounded-control border border-line">
      <ThemePreviewHalf theme={id === "dark" ? "dark" : "light"} />
      {id === "system" && <ThemePreviewHalf theme="dark" clip="polygon(100% 0, 100% 100%, 0 100%)" />}
    </div>
  );
}
