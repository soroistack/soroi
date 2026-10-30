import type { LucideIcon } from "lucide-react";
import { Database, Plus, Rocket, Sparkles } from "lucide-react";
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
}

// Actions navigate to their pages for now. Their routes come with the server and database features.
const ACTIONS: PaletteCommand[] = [
  {
    id: "action:new-app",
    label: "New app",
    group: "Actions",
    icon: Plus,
    to: "/apps/new",
    keywords: ["create", "deploy", "repo", "github", "gitlab", "app"],
  },
  {
    id: "action:set-up-project",
    label: "Set up a project",
    group: "Actions",
    icon: Sparkles,
    to: "/launch",
    keywords: [
      "new",
      "project",
      "app",
      "server",
      "database",
      "domain",
      "launch",
    ],
  },
  {
    id: "action:launch-server",
    label: "Launch server",
    group: "Actions",
    icon: Rocket,
    to: "/servers/new",
    keywords: ["create", "new", "server", "vm"],
  },
  {
    id: "action:create-database",
    label: "Create database",
    group: "Actions",
    icon: Database,
    to: "/databases/new",
    keywords: ["new", "postgres", "db"],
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
