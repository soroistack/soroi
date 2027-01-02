import type { LucideIcon } from "lucide-react";
import { Plus, Rocket } from "lucide-react";
import { NAV_ITEMS } from "~/features/shell/nav-items";

export interface PaletteCommand {
  id: string;
  label: string;
  group: "Actions" | "Go to" | "Apps" | "Servers" | "Resources";
  icon: LucideIcon;
  to: string;
  keywords: string[];
  // Shown instead of `to` when the command does not navigate, e.g. "reboot".
  detail?: string;
  shortcut?: string;
  // Hidden from members, who cannot do it.
  managersOnly?: boolean;
}

// Actions navigate to their pages for now. Their routes come with the server and database features.
const ACTIONS: PaletteCommand[] = [
  {
    id: "action:new-app",
    label: "New app",
    group: "Actions",
    icon: Plus,
    to: "/apps/new",
    keywords: ["create", "deploy", "repo", "github", "app"],
    managersOnly: true,
  },
  {
    id: "action:launch-server",
    label: "Launch server",
    group: "Actions",
    icon: Rocket,
    to: "/servers/new",
    keywords: ["create", "new", "server", "vm"],
  },
];

export const PALETTE_COMMANDS: PaletteCommand[] = [
  ...ACTIONS,
  ...NAV_ITEMS.map((item) => ({
    id: `nav:${item.to}`,
    label: item.label,
    group: "Go to" as const,
    icon: item.icon,
    to: item.to,
    keywords: item.keywords ?? [],
  })),
];
