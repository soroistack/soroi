import { Menu, setAdminTheme } from "@kaarel/admin-ui";
import { Moon, Palette, Sun } from "lucide-react";

export function ThemeMenu() {
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          aria-label="Theme"
          title="Theme"
          className="text-sidebar-muted hover:text-sidebar-fg rounded-chip flex size-8 cursor-pointer items-center justify-center"
        >
          <Palette className="size-4" />
        </button>
      }
      items={[
        { label: "Light", icon: Sun, onSelect: () => setAdminTheme({ theme: "light" }) },
        { label: "Dark", icon: Moon, onSelect: () => setAdminTheme({ theme: "dark" }) },
        { kind: "separator" },
        { label: "Ember brand", onSelect: () => setAdminTheme({ brand: "ember" }) },
        { label: "Indigo brand", onSelect: () => setAdminTheme({ brand: "indigo" }) },
        { label: "Forest brand", onSelect: () => setAdminTheme({ brand: "forest" }) },
      ]}
    />
  );
}
