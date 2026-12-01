import type { Icon } from "lucide-react";
import type { ComponentProps } from "react";
import { useEffect, useState } from "react";

export type LucideIconData = NonNullable<ComponentProps<typeof Icon>["icon"]>;
type LucideIcons = Record<string, LucideIconData>;

let loading: Promise<LucideIcons> | undefined;

// All lucide icons by kebab-case name, from the one file the build writes (scripts/lucide-icons-plugin.ts).
export function loadLucideIcons() {
  loading ??= fetch("/lucide-icons.json").then((response) => {
    if (!response.ok) throw new Error(`lucide icons: HTTP ${response.status}`);
    return response.json() as Promise<LucideIcons>;
  });
  // A failed load is not cached, so the next icon tries again.
  loading.catch(() => (loading = undefined));
  return loading;
}

// Null until the icons have loaded, and on the server.
export function useLucideIcons() {
  const [icons, setIcons] = useState<LucideIcons | null>(null);
  useEffect(() => {
    let live = true;
    loadLucideIcons().then(
      (loaded) => live && setIcons(loaded),
      (error: unknown) => console.error(error),
    );
    return () => {
      live = false;
    };
  }, []);
  return icons;
}
