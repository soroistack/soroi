import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "~/features/i18n/messages";
import type { Translate } from "~/features/i18n/translator";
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
}

type StaticCommand = Omit<PaletteCommand, "label"> & { label: MessageKey };

// Actions navigate to their pages for now. Their routes come with the server and database features.
const ACTIONS: StaticCommand[] = [
  {
    id: "action:new-app",
    label: "commandPalette.newApp",
    group: "Actions",
    icon: Plus,
    to: "/apps/new",
    keywords: ["create", "deploy", "repo", "github", "app"],
  },
  {
    id: "action:launch-server",
    label: "commandPalette.launchServer",
    group: "Actions",
    icon: Rocket,
    to: "/servers/new",
    keywords: ["create", "new", "server", "vm"],
  },
];

const STATIC_COMMANDS: StaticCommand[] = [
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

export function paletteCommands(t: Translate): PaletteCommand[] {
  return STATIC_COMMANDS.map((command) => ({
    ...command,
    label: t(command.label),
  }));
}
