import type { Theme } from "~/features/accounts/accounts";
import { ThemePreviewHalf } from "~/features/settings/components/ThemePreviewHalf";

// A tiny page in the theme's own tokens. "system" shows both halves.
export function ThemePreview({ id }: { id: Theme }) {
  return (
    <div className="rounded-control border-line relative h-20 overflow-hidden border">
      <ThemePreviewHalf theme={id === "dark" ? "dark" : "light"} />
      {id === "system" && (
        <ThemePreviewHalf
          theme="dark"
          clip="polygon(100% 0, 100% 100%, 0 100%)"
        />
      )}
    </div>
  );
}
